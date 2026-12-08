"""Optional server-side identity proof; never a Google review gate."""
from dataclasses import dataclass
import hashlib
import hmac
import re
from collections.abc import Mapping


@dataclass(frozen=True)
class AccountProof:
    status: str = "unverified"
    subject_key: str | None = None


SAFE_ID = re.compile(r"[A-Za-z0-9_-]{1,128}\Z")
NONCE = re.compile(r"[A-Za-z0-9_-]{32,128}\Z")


def google_claims(token, audience):
    """Use Google's SDK; no credentials or token values are logged."""
    from google.auth.transport.requests import Request
    from google.oauth2.id_token import verify_oauth2_token
    return verify_oauth2_token(token, Request(), audience=audience)


def verify_account(token, *, consent, client_id, tenant, expected_nonce,
                   hmac_key, consume_nonce, verifier=google_claims):
    """Return proof of account control, never a verdict on authenticity.

    The trusted caller binds the nonce to a single session and tenant with
    short expiry, and consume_nonce must atomically redeem that same nonce.
    No input from a browser may select the expected nonce, tenant or key.
    The optional Google review link must remain independent of this result.
    """
    unknown = AccountProof()
    if consent is not True:
        return unknown
    if not isinstance(token, str) or not 1 <= len(token) <= 16384:
        return unknown
    if not isinstance(client_id, str) or not client_id.endswith(".apps.googleusercontent.com"):
        return unknown
    if not isinstance(tenant, str) or not SAFE_ID.fullmatch(tenant):
        return unknown
    if not isinstance(expected_nonce, str) or not NONCE.fullmatch(expected_nonce):
        return unknown
    if not isinstance(hmac_key, bytes) or len(hmac_key) < 32:
        return unknown
    try:
        claims = verifier(token, client_id)
        if not isinstance(claims, Mapping):
            return unknown
        # The SDK validates signature, expiry, issuer, and audience. Require
        # the expected issuer and single audience defensively as well.
        if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            return unknown
        if claims.get("aud") != client_id:
            return unknown
        if claims.get("azp", client_id) != client_id:
            return unknown
        nonce, sub = claims.get("nonce"), claims.get("sub")
        if not isinstance(nonce, str) or not hmac.compare_digest(nonce.encode(), expected_nonce.encode()):
            return unknown
        if not isinstance(sub, str) or not SAFE_ID.fullmatch(sub):
            return unknown
        if consume_nonce(expected_nonce) is not True:
            return unknown
        key = hmac.new(hmac_key, ("reviewguard-v1\0" + tenant + "\0" + sub).encode(), hashlib.sha256).hexdigest()
        return AccountProof("verified_account_control", key)
    except Exception:
        # Provider/network/configuration failures never imply fraud.
        return unknown
