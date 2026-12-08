import unittest
from reviewguard_identity import verify_account


class IdentityTests(unittest.TestCase):
    def setUp(self):
        self.nonce = 'x' * 43
        self.client = 'example.apps.googleusercontent.com'
        self.claims = {'iss': 'https://accounts.google.com', 'aud': self.client,
                       'nonce': self.nonce, 'sub': '123456789', 'email': 'private@example.com'}
        self.used = set()
        self.calls = 0

    def verify(self, token, audience):
        self.calls += 1
        self.assertEqual(audience, self.client)
        return self.claims

    def consume(self, nonce):
        if nonce in self.used:
            return False
        self.used.add(nonce)
        return True

    def proof(self, **overrides):
        kwargs = dict(consent=True, client_id=self.client, tenant='aveiro',
                      expected_nonce=self.nonce, hmac_key=b'k'*32,
                      consume_nonce=self.consume, verifier=self.verify)
        kwargs.update(overrides)
        return verify_account('synthetic-token', **kwargs)

    def test_valid_control_is_not_fake_verdict(self):
        result = self.proof()
        self.assertEqual(result.status, 'verified_account_control')
        self.assertEqual(len(result.subject_key), 64)
        self.assertNotIn('private', repr(result))

    def test_optional_and_no_consent(self):
        self.assertEqual(self.proof(consent=False).status, 'unverified')
        self.assertEqual(self.calls, 0)

    def test_replay(self):
        self.proof()
        self.assertEqual(self.proof().status, 'unverified')

    def test_wrong_nonce(self):
        self.claims['nonce'] = 'z'*43
        self.assertEqual(self.proof().status, 'unverified')
        self.assertFalse(self.used)

    def test_wrong_audience(self):
        self.claims['aud'] = 'other'
        self.assertEqual(self.proof().status, 'unverified')

    def test_bad_issuer(self):
        self.claims['iss'] = 'https://example.com'
        self.assertEqual(self.proof().status, 'unverified')

    def test_tenant_isolation(self):
        first = self.proof().subject_key
        self.used.clear()
        self.assertNotEqual(first, self.proof(tenant='other').subject_key)

    def test_provider_failure_is_not_fraud(self):
        def down(*args):
            raise RuntimeError('provider unavailable')
        self.assertEqual(self.proof(verifier=down).status, 'unverified')

    def test_invalid_config(self):
        self.assertEqual(self.proof(hmac_key=b'short').status, 'unverified')
        self.assertEqual(self.calls, 0)


if __name__ == '__main__':
    unittest.main()
