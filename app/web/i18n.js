// Page language: English text lives in the HTML (data-t keys); other languages are below.
// Order: ?lang= in the URL, then the visitor's earlier choice, then the browser language.
(function () {
  const L = {
    pt: {
      title: "Mais avaliações no Google, mais clientes · Client Reviews QR",
      "nav.how": "Como funciona", "nav.prices": "Preços", "nav.faq": "Perguntas", "nav.lang": "Idioma", "nav.login": "Entrar", "nav.signup": "Criar conta",
      "hero.h1": "Mais avaliações no Google. Mais clientes. A partir de hoje.",
      "hero.lede": "Uma pequena placa com um código QR fica no seu balcão. Os seus clientes leem-no com o telemóvel e deixam uma avaliação no Google em 30 segundos. Mais avaliações colocam-no mais acima no Google Maps, e isso traz pessoas novas à sua porta.",
      "hero.label": "Verifique o seu negócio grátis", "hero.ph": "Nome do seu negócio e cidade", "hero.cta": "Verificar o meu negócio",
      "hero.f1": "Grátis", "hero.f2": "30 segundos", "hero.f3": "Sem cartão",
      "hero.tip": "Também pode colar o seu link do Google Maps.", "hero.example": "Ver um exemplo real",
      "mock.q": "Como foi a sua visita?", "mock.pick": "Toque nas estrelas", "mock.btn": "Publicar no Google",
      "hero.cap": "A sua placa no balcão. Os clientes leem o código, escolhem as estrelas e publicam no Google.",
      "gain.h2": "Porque as avaliações lhe trazem dinheiro",
      "gain.s1": "Mais avaliações", "gain.p1": "A maioria dos seus clientes está satisfeita. Só não se lembra de escrever. A placa lembra-os no momento certo, enquanto esperam ou pagam.",
      "gain.s2": "Mais acima no Google Maps", "gain.p2": "O Google mostra mais vezes os negócios com mais avaliações recentes. Quando alguém perto procura “café” ou “cabeleireiro”, aparece antes dos outros.",
      "gain.s3": "Entram mais pessoas", "gain.p3": "As pessoas escolhem o sítio com mais estrelas e mais avaliações. Mais visitas são mais vendas, todos os dias, sem pagar publicidade.",
      "gain.exh": "Um exemplo simples",
      "gain.ex": "Um café serve 150 clientes por dia. Se só 1 em cada 50 ler a placa e deixar uma avaliação, são cerca de 3 avaliações novas por dia, ou perto de 90 por mês. A maioria das lojas da zona recebe menos de 5 avaliações novas por mês.",
      "gain.exfine": "Uma ilustração da ideia, não uma promessa. Os resultados dependem dos seus clientes e de onde coloca a placa.",
      "fair.h2": "Cada cliente dá as estrelas que quiser",
      "fair.p1": "5 estrelas ou 1 estrela, todas as avaliações vão diretamente para o Google. Nunca escrevemos avaliações, nunca escondemos as más e nunca filtramos ninguém. É o que as regras do Google exigem, e é o que torna a sua classificação credível para novos clientes.",
      "fair.p2": "Um bom negócio com muitas avaliações honestas ganha. Uma rara avaliação má, respondida com educação, mostra que se importa.",
      "how.h2": "Como funciona",
      "how.s1": "Verifique o seu negócio", "how.p1": "Escreva o nome do seu negócio. Em 30 segundos mostramos as suas estrelas e avaliações no Google ao lado das lojas perto de si, e a rapidez do seu site no telemóvel. Grátis.",
      "how.s2": "Receba a sua placa", "how.p2": "O seu logótipo numa placa pronta a imprimir. Testamos o código QR antes de imprimir, para funcionar sempre.",
      "how.s3": "Coloque-a no balcão", "how.p3": "Os clientes leem o código, escolhem as estrelas e publicam no Google. Com o Review Kit, também configuramos a sua página de empresa no Google.",
      "how.cta": "Verificar o meu negócio grátis",
      "made.h2": "Feito para todas as lojas, cafés, salões e clínicas", "made.p": "Se as pessoas o encontram no Google Maps, uma placa de avaliações funciona para si. Em qualquer país, em qualquer língua.",
      "price.h2": "O que paga: uma vez, sem assinatura", "price.sub": "Preços em dólares americanos. Paga uma vez. Sem mensalidades.",
      "price.free": "Verificação grátis", "price.f1": "As suas estrelas e avaliações no Google ao lado das lojas perto de si", "price.f2": "A rapidez do seu site no telemóvel", "price.f3": "Uma pré-visualização da sua placa", "price.freecta": "Começar grátis",
      "price.rep": "Relatório completo", "price.r1": "Tudo o que está na verificação grátis", "price.r2": "Os nomes e classificações dos seus concorrentes", "price.r3": "Todos os problemas que encontrámos no seu site", "price.r4": "Um plano passo a passo em palavras simples, pronto a imprimir", "price.repcta": "Obter o relatório",
      "price.done": "Nós fazemos por si", "price.kit": "Review Kit", "price.k1": "O relatório completo", "price.k2": "A sua placa com o seu logótipo, pronta a imprimir", "price.k3": "A sua própria página de avaliação que abre quando os clientes leem o código", "price.k4": "Configuramos a sua página de empresa no Google em 48 horas", "price.kitcta": "Obter o Review Kit",
      "trust.t1": "Pagamento seguro com Stripe", "trust.t2": "Reembolso garantido em 7 dias", "trust.t3": "Cada código QR testado antes de imprimir", "trust.t4": "Segue as regras de avaliações do Google",
      "faq.h2": "Perguntas que os donos nos fazem",
      "faq.q1": "Preciso de perceber de computadores ou SEO?", "faq.a1": "Não. Escreve o nome do seu negócio e nós tratamos do resto. Se sabe enviar uma mensagem, sabe usar isto.",
      "faq.q2": "E se um cliente deixar uma avaliação má?", "faq.a2": "Vai para o Google como todas as outras. É justo, e é o que o Google exige. Responda com educação e resolva o problema: os novos clientes confiam num negócio que responde.",
      "faq.q3": "Vocês escrevem avaliações por mim?", "faq.a3": "Nunca. Só os seus clientes reais escrevem avaliações, com as suas estrelas e as suas palavras, no próprio Google.",
      "faq.q4": "O Google permite isto?", "faq.a4": "Sim. O Google permite pedir avaliações a todos os seus clientes. O que o Google proíbe são avaliações falsas, pagar por avaliações e pedir só aos clientes satisfeitos. A nossa placa pede a todos da mesma forma.",
      "faq.q5": "Como imprimo a placa?", "faq.a5": "Recebe um ficheiro pronto a imprimir. Imprima numa impressora normal ou numa gráfica, em A5 ou A4, e coloque-a junto à caixa, onde as pessoas esperam ou pagam.",
      "faq.q6": "E se não ficar satisfeito?", "faq.a6": "Envie um email para info@dnaweb.ai no prazo de 7 dias e devolvemos tudo, sem perguntas.",
      "foot.about": "Client Reviews QR ajuda negócios locais a receber mais avaliações honestas no Google dos clientes que já têm.",
      "foot.dwabout": "Sobre a DNA WEB", "foot.security": "Segurança e confiança", "foot.founded": "Fundada por", "foot.product": "Produto", "foot.check": "Verificação grátis", "foot.company": "Empresa", "foot.contact": "Contacte-nos", "foot.mine": "Os meus relatórios", "foot.legal": "Legal", "foot.terms": "Termos de serviço", "foot.privacy": "Política de privacidade", "foot.refunds": "Política de reembolso",
      "foot.fine": "© 2026 DNA WEB. As verificações usam dados públicos do Google, a sua página inicial e o teste PageSpeed do Google. Os números são exemplos, não previsões. Nunca publicamos avaliações por si: os clientes escolhem as suas estrelas no Google. Google e Google Maps são marcas da Google LLC; este serviço não é afiliado à Google. Fotos: Unsplash.",
    },
    es: {
      title: "Más reseñas en Google, más clientes · Client Reviews QR",
      "nav.how": "Cómo funciona", "nav.prices": "Precios", "nav.faq": "Preguntas", "nav.lang": "Idioma", "nav.login": "Entrar", "nav.signup": "Crear cuenta",
      "hero.h1": "Más reseñas en Google. Más clientes. Desde hoy.",
      "hero.lede": "Un pequeño cartel con un código QR en su mostrador. Sus clientes lo escanean con el móvil y dejan una reseña en Google en 30 segundos. Más reseñas le suben en Google Maps, y eso trae gente nueva a su puerta.",
      "hero.label": "Revise su negocio gratis", "hero.ph": "Nombre de su negocio y ciudad", "hero.cta": "Revisar mi negocio",
      "hero.f1": "Gratis", "hero.f2": "30 segundos", "hero.f3": "Sin tarjeta",
      "hero.tip": "También puede pegar su enlace de Google Maps.", "hero.example": "Ver un ejemplo real",
      "mock.q": "¿Qué tal su visita?", "mock.pick": "Toque sus estrellas", "mock.btn": "Publicar en Google",
      "hero.cap": "Su cartel en el mostrador. Los clientes escanean, eligen sus estrellas y publican en Google.",
      "gain.h2": "Por qué las reseñas le traen dinero",
      "gain.s1": "Más reseñas", "gain.p1": "La mayoría de sus clientes están contentos. Simplemente no piensan en escribir. El cartel se lo recuerda en el momento justo, mientras esperan o pagan.",
      "gain.s2": "Más arriba en Google Maps", "gain.p2": "Google muestra más a menudo los negocios con más reseñas recientes. Cuando alguien cerca busca “cafetería” o “peluquería”, usted aparece antes que los demás.",
      "gain.s3": "Entra más gente", "gain.p3": "La gente elige el sitio con más estrellas y más reseñas. Más visitas son más ventas, cada día, sin pagar anuncios.",
      "gain.exh": "Un ejemplo sencillo",
      "gain.ex": "Una cafetería atiende a 150 clientes al día. Si solo 1 de cada 50 escanea el cartel y deja una reseña, son unas 3 reseñas nuevas al día, o unas 90 al mes. La mayoría de las tiendas cercanas reciben menos de 5 reseñas nuevas al mes.",
      "gain.exfine": "Una ilustración de la idea, no una promesa. Sus resultados dependen de sus clientes y de dónde ponga el cartel.",
      "fair.h2": "Cada cliente da las estrellas que quiere",
      "fair.p1": "5 estrellas o 1 estrella, cada reseña va directamente a Google. Nunca escribimos reseñas, nunca ocultamos las malas y nunca filtramos a nadie. Es lo que exigen las normas de Google, y es lo que hace creíble su valoración para nuevos clientes.",
      "fair.p2": "Gana un buen negocio con muchas reseñas honestas. Una rara reseña mala, respondida con educación, demuestra que le importa.",
      "how.h2": "Cómo funciona",
      "how.s1": "Revise su negocio", "how.p1": "Escriba el nombre de su negocio. En 30 segundos le mostramos sus estrellas y reseñas de Google junto a las tiendas cercanas, y lo rápido que abre su web en el móvil. Gratis.",
      "how.s2": "Reciba su cartel", "how.p2": "Su logotipo en un cartel listo para imprimir. Probamos el código QR antes de imprimir, para que siempre funcione.",
      "how.s3": "Póngalo en su mostrador", "how.p3": "Los clientes escanean, eligen sus estrellas y publican en Google. Con el Review Kit, también le configuramos su ficha de empresa en Google.",
      "how.cta": "Revisar mi negocio gratis",
      "made.h2": "Hecho para cada tienda, cafetería, peluquería y clínica", "made.p": "Si la gente le encuentra en Google Maps, un cartel de reseñas funciona para usted. En cualquier país, en cualquier idioma.",
      "price.h2": "Lo que paga: una vez, sin suscripción", "price.sub": "Precios en dólares estadounidenses. Pague una vez. Sin cuotas mensuales.",
      "price.free": "Revisión gratis", "price.f1": "Sus estrellas y reseñas de Google junto a las tiendas cercanas", "price.f2": "Lo rápido que abre su web en el móvil", "price.f3": "Una vista previa de su cartel", "price.freecta": "Empezar gratis",
      "price.rep": "Informe completo", "price.r1": "Todo lo de la revisión gratis", "price.r2": "Los nombres y valoraciones de sus competidores", "price.r3": "Cada problema que encontramos en su web", "price.r4": "Un plan paso a paso en palabras sencillas, listo para imprimir", "price.repcta": "Obtener el informe",
      "price.done": "Lo hacemos por usted", "price.kit": "Review Kit", "price.k1": "El informe completo", "price.k2": "Su cartel con su logotipo, listo para imprimir", "price.k3": "Su propia página de reseñas que se abre al escanear", "price.k4": "Configuramos su ficha de empresa en Google en 48 horas", "price.kitcta": "Obtener el Review Kit",
      "trust.t1": "Pago seguro con Stripe", "trust.t2": "Garantía de devolución de 7 días", "trust.t3": "Cada código QR probado antes de imprimir", "trust.t4": "Cumple las normas de reseñas de Google",
      "faq.h2": "Preguntas que nos hacen los dueños",
      "faq.q1": "¿Necesito saber de ordenadores o de SEO?", "faq.a1": "No. Usted escribe el nombre de su negocio y nosotros hacemos el resto. Si sabe enviar un mensaje, sabe usar esto.",
      "faq.q2": "¿Y si un cliente deja una reseña mala?", "faq.a2": "Va a Google como todas las demás. Es justo, y es lo que exige Google. Responda con educación y arregle el problema: los nuevos clientes confían en un negocio que responde.",
      "faq.q3": "¿Escriben reseñas por mí?", "faq.a3": "Nunca. Solo sus clientes reales escriben reseñas, con sus propias estrellas y sus propias palabras, en el mismo Google.",
      "faq.q4": "¿Lo permite Google?", "faq.a4": "Sí. Google le permite pedir una reseña a todos sus clientes. Lo que Google prohíbe son las reseñas falsas, pagar por reseñas y pedirlas solo a los clientes contentos. Nuestro cartel pide a todos de la misma manera.",
      "faq.q5": "¿Cómo imprimo el cartel?", "faq.a5": "Recibe un archivo listo para imprimir. Imprímalo en cualquier impresora o en una imprenta, en A5 o A4, y póngalo junto a la caja, donde la gente espera o paga.",
      "faq.q6": "¿Y si no quedo contento?", "faq.a6": "Escriba a info@dnaweb.ai en un plazo de 7 días y le devolvemos todo, sin preguntas.",
      "foot.about": "Client Reviews QR ayuda a los negocios locales a conseguir más reseñas honestas en Google de los clientes que ya tienen.",
      "foot.dwabout": "Sobre DNA WEB", "foot.security": "Seguridad y confianza", "foot.founded": "Fundada por", "foot.product": "Producto", "foot.check": "Revisión gratis", "foot.company": "Empresa", "foot.contact": "Contáctenos", "foot.mine": "Mis informes", "foot.legal": "Legal", "foot.terms": "Términos del servicio", "foot.privacy": "Política de privacidad", "foot.refunds": "Política de reembolso",
      "foot.fine": "© 2026 DNA WEB. Las revisiones usan datos públicos de Google, su página de inicio y la prueba PageSpeed de Google. Las cifras son ejemplos, no previsiones. Nunca publicamos reseñas por usted: los clientes eligen sus estrellas en Google. Google y Google Maps son marcas de Google LLC; este servicio no está afiliado a Google. Fotos: Unsplash.",
    },
    fr: {
      title: "Plus d'avis Google, plus de clients · Client Reviews QR",
      "nav.how": "Comment ça marche", "nav.prices": "Tarifs", "nav.faq": "Questions", "nav.lang": "Langue", "nav.login": "Se connecter", "nav.signup": "Créer un compte",
      "hero.h1": "Plus d'avis Google. Plus de clients. Dès aujourd'hui.",
      "hero.lede": "Un petit panneau avec un QR code est posé sur votre comptoir. Vos clients le scannent avec leur téléphone et laissent un avis sur Google en 30 secondes. Plus d'avis vous placent plus haut sur Google Maps, et cela fait entrer de nouveaux clients.",
      "hero.label": "Vérifiez votre commerce gratuitement", "hero.ph": "Nom de votre commerce et ville", "hero.cta": "Vérifier mon commerce",
      "hero.f1": "Gratuit", "hero.f2": "30 secondes", "hero.f3": "Sans carte bancaire",
      "hero.tip": "Vous pouvez aussi coller votre lien Google Maps.", "hero.example": "Voir un vrai exemple",
      "mock.q": "Comment s'est passée votre visite ?", "mock.pick": "Touchez vos étoiles", "mock.btn": "Publier sur Google",
      "hero.cap": "Votre panneau sur le comptoir. Les clients scannent, choisissent leurs étoiles et publient sur Google.",
      "gain.h2": "Pourquoi les avis vous rapportent de l'argent",
      "gain.s1": "Plus d'avis", "gain.p1": "La plupart de vos clients sont contents. Ils ne pensent simplement pas à écrire. Le panneau le leur rappelle au bon moment, quand ils attendent ou paient.",
      "gain.s2": "Plus haut sur Google Maps", "gain.p2": "Google montre plus souvent les commerces qui ont plus d'avis récents. Quand quelqu'un à proximité cherche « café » ou « coiffeur », vous apparaissez avant les autres.",
      "gain.s3": "Plus de gens entrent", "gain.p3": "Les gens choisissent l'endroit qui a le plus d'étoiles et d'avis. Plus de visites, c'est plus de ventes, chaque jour, sans payer de publicité.",
      "gain.exh": "Un exemple simple",
      "gain.ex": "Un café sert 150 clients par jour. Si seulement 1 sur 50 scanne le panneau et laisse un avis, cela fait environ 3 nouveaux avis par jour, soit près de 90 par mois. La plupart des commerces voisins reçoivent moins de 5 nouveaux avis par mois.",
      "gain.exfine": "Une illustration de l'idée, pas une promesse. Vos résultats dépendent de vos clients et de l'endroit où vous placez le panneau.",
      "fair.h2": "Chaque client donne les étoiles qu'il veut",
      "fair.p1": "5 étoiles ou 1 étoile, chaque avis va directement sur Google. Nous n'écrivons jamais d'avis, ne cachons jamais les mauvais et ne filtrons personne. C'est ce qu'exigent les règles de Google, et c'est ce qui rend votre note crédible aux yeux des nouveaux clients.",
      "fair.p2": "Un bon commerce avec beaucoup d'avis honnêtes gagne. Un rare mauvais avis, auquel vous répondez poliment, montre que vous êtes attentif.",
      "how.h2": "Comment ça marche",
      "how.s1": "Vérifiez votre commerce", "how.p1": "Tapez le nom de votre commerce. En 30 secondes, nous montrons vos étoiles et avis Google à côté des commerces voisins, et la vitesse de votre site sur téléphone. Gratuit.",
      "how.s2": "Recevez votre panneau", "how.p2": "Votre logo sur un panneau prêt à imprimer. Nous testons le QR code avant l'impression, pour qu'il fonctionne toujours.",
      "how.s3": "Posez-le sur votre comptoir", "how.p3": "Les clients scannent, choisissent leurs étoiles et publient sur Google. Avec le Review Kit, nous configurons aussi votre fiche d'établissement Google.",
      "how.cta": "Vérifier mon commerce gratuitement",
      "made.h2": "Fait pour chaque boutique, café, salon et cabinet", "made.p": "Si les gens vous trouvent sur Google Maps, un panneau d'avis fonctionne pour vous. Dans tous les pays, dans toutes les langues.",
      "price.h2": "Ce que vous payez : une fois, sans abonnement", "price.sub": "Prix en dollars américains. Un seul paiement. Pas de frais mensuels.",
      "price.free": "Vérification gratuite", "price.f1": "Vos étoiles et avis Google à côté des commerces voisins", "price.f2": "La vitesse de votre site sur téléphone", "price.f3": "Un aperçu de votre panneau", "price.freecta": "Commencer gratuitement",
      "price.rep": "Rapport complet", "price.r1": "Tout ce qui est dans la vérification gratuite", "price.r2": "Les noms et notes de vos concurrents", "price.r3": "Chaque problème trouvé sur votre site", "price.r4": "Un plan étape par étape en mots simples, prêt à imprimer", "price.repcta": "Obtenir le rapport",
      "price.done": "Nous le faisons pour vous", "price.kit": "Review Kit", "price.k1": "Le rapport complet", "price.k2": "Votre panneau avec votre logo, prêt à imprimer", "price.k3": "Votre propre page d'avis qui s'ouvre au scan", "price.k4": "Nous configurons votre fiche Google sous 48 heures", "price.kitcta": "Obtenir le Review Kit",
      "trust.t1": "Paiement sécurisé par Stripe", "trust.t2": "Satisfait ou remboursé sous 7 jours", "trust.t3": "Chaque QR code testé avant impression", "trust.t4": "Respecte les règles de Google sur les avis",
      "faq.h2": "Les questions que nous posent les commerçants",
      "faq.q1": "Faut-il s'y connaître en informatique ou en SEO ?", "faq.a1": "Non. Vous tapez le nom de votre commerce, nous faisons le reste. Si vous savez envoyer un SMS, vous savez utiliser ceci.",
      "faq.q2": "Et si un client laisse un mauvais avis ?", "faq.a2": "Il va sur Google comme tous les autres. C'est juste, et c'est ce que Google exige. Répondez poliment et réglez le problème : les nouveaux clients font confiance à un commerce qui répond.",
      "faq.q3": "Écrivez-vous des avis à ma place ?", "faq.a3": "Jamais. Seuls vos vrais clients écrivent des avis, avec leurs propres étoiles et leurs propres mots, directement sur Google.",
      "faq.q4": "Google l'autorise-t-il ?", "faq.a4": "Oui. Google vous permet de demander un avis à tous vos clients. Ce que Google interdit, ce sont les faux avis, payer pour des avis et ne demander qu'aux clients satisfaits. Notre panneau demande à tout le monde de la même façon.",
      "faq.q5": "Comment imprimer le panneau ?", "faq.a5": "Vous recevez un fichier prêt à imprimer. Imprimez-le sur n'importe quelle imprimante ou chez un imprimeur, en A5 ou A4, et posez-le près de la caisse, là où les gens attendent ou paient.",
      "faq.q6": "Et si je ne suis pas satisfait ?", "faq.a6": "Écrivez à info@dnaweb.ai sous 7 jours et nous vous remboursons intégralement, sans question.",
      "foot.about": "Client Reviews QR aide les commerces de proximité à obtenir plus d'avis Google honnêtes de la part des clients qu'ils ont déjà.",
      "foot.dwabout": "À propos de DNA WEB", "foot.security": "Sécurité et confiance", "foot.founded": "Fondée par", "foot.product": "Produit", "foot.check": "Vérification gratuite", "foot.company": "Entreprise", "foot.contact": "Nous contacter", "foot.mine": "Mes rapports", "foot.legal": "Mentions légales", "foot.terms": "Conditions d'utilisation", "foot.privacy": "Politique de confidentialité", "foot.refunds": "Politique de remboursement",
      "foot.fine": "© 2026 DNA WEB. Les vérifications utilisent les données publiques de Google, votre page d'accueil et le test PageSpeed de Google. Les chiffres sont des exemples, pas des prévisions. Nous ne publions jamais d'avis à votre place : les clients choisissent leurs étoiles sur Google. Google et Google Maps sont des marques de Google LLC ; ce service n'est pas affilié à Google. Photos : Unsplash.",
    },
    de: {
      title: "Mehr Google-Bewertungen, mehr Kunden · Client Reviews QR",
      "nav.how": "So funktioniert es", "nav.prices": "Preise", "nav.faq": "Fragen", "nav.lang": "Sprache", "nav.login": "Anmelden", "nav.signup": "Registrieren",
      "hero.h1": "Mehr Google-Bewertungen. Mehr Kunden. Ab heute.",
      "hero.lede": "Ein kleines Schild mit QR-Code steht auf Ihrer Theke. Ihre Kunden scannen es mit dem Handy und hinterlassen in 30 Sekunden eine Bewertung bei Google. Mehr Bewertungen bringen Sie auf Google Maps nach oben, und das bringt neue Kunden in Ihren Laden.",
      "hero.label": "Prüfen Sie Ihr Geschäft kostenlos", "hero.ph": "Name Ihres Geschäfts und Stadt", "hero.cta": "Mein Geschäft prüfen",
      "hero.f1": "Kostenlos", "hero.f2": "30 Sekunden", "hero.f3": "Keine Karte nötig",
      "hero.tip": "Sie können auch Ihren Google-Maps-Link einfügen.", "hero.example": "Ein echtes Beispiel ansehen",
      "mock.q": "Wie war Ihr Besuch?", "mock.pick": "Tippen Sie auf Ihre Sterne", "mock.btn": "Bei Google posten",
      "hero.cap": "Ihr Schild auf der Theke. Kunden scannen, wählen ihre Sterne und posten bei Google.",
      "gain.h2": "Warum Bewertungen Ihnen Geld bringen",
      "gain.s1": "Mehr Bewertungen", "gain.p1": "Die meisten Ihrer Kunden sind zufrieden. Sie denken nur nicht daran, etwas zu schreiben. Das Schild erinnert sie im richtigen Moment, beim Warten oder Bezahlen.",
      "gain.s2": "Weiter oben auf Google Maps", "gain.p2": "Google zeigt Geschäfte mit mehr aktuellen Bewertungen häufiger an. Wenn jemand in der Nähe nach „Café“ oder „Friseur“ sucht, erscheinen Sie vor den anderen.",
      "gain.s3": "Mehr Menschen kommen herein", "gain.p3": "Menschen wählen den Ort mit mehr Sternen und mehr Bewertungen. Mehr Besuche bedeuten mehr Umsatz, jeden Tag, ohne Werbung zu bezahlen.",
      "gain.exh": "Ein einfaches Beispiel",
      "gain.ex": "Ein Café bedient 150 Gäste am Tag. Wenn nur 1 von 50 das Schild scannt und eine Bewertung schreibt, sind das etwa 3 neue Bewertungen am Tag, also rund 90 im Monat. Die meisten Geschäfte in der Nähe bekommen weniger als 5 neue Bewertungen im Monat.",
      "gain.exfine": "Eine Veranschaulichung der Idee, kein Versprechen. Ihre Ergebnisse hängen von Ihren Kunden ab und davon, wo Sie das Schild aufstellen.",
      "fair.h2": "Jeder Kunde gibt die Sterne, die er will",
      "fair.p1": "5 Sterne oder 1 Stern: Jede Bewertung geht direkt zu Google. Wir schreiben nie Bewertungen, verstecken nie schlechte und filtern niemanden heraus. Das verlangen die Regeln von Google, und genau das macht Ihre Bewertung für neue Kunden glaubwürdig.",
      "fair.p2": "Ein gutes Geschäft mit vielen ehrlichen Bewertungen gewinnt. Eine seltene schlechte Bewertung, höflich beantwortet, zeigt, dass Ihnen Ihre Kunden wichtig sind.",
      "how.h2": "So funktioniert es",
      "how.s1": "Prüfen Sie Ihr Geschäft", "how.p1": "Geben Sie den Namen Ihres Geschäfts ein. In 30 Sekunden zeigen wir Ihre Google-Sterne und Bewertungen neben den Geschäften in Ihrer Nähe und wie schnell Ihre Website auf dem Handy lädt. Kostenlos.",
      "how.s2": "Holen Sie sich Ihr Schild", "how.p2": "Ihr Logo auf einem druckfertigen Schild. Wir testen den QR-Code vor dem Druck, damit er immer funktioniert.",
      "how.s3": "Stellen Sie es auf die Theke", "how.p3": "Kunden scannen, wählen ihre Sterne und posten bei Google. Mit dem Review Kit richten wir auch Ihr Google-Unternehmensprofil für Sie ein.",
      "how.cta": "Mein Geschäft kostenlos prüfen",
      "made.h2": "Gemacht für jeden Laden, jedes Café, jeden Salon und jede Praxis", "made.p": "Wenn Menschen Sie auf Google Maps finden, funktioniert ein Bewertungsschild für Sie. In jedem Land, in jeder Sprache.",
      "price.h2": "Was Sie zahlen: einmal, ohne Abo", "price.sub": "Preise in US-Dollar. Einmal zahlen. Keine monatlichen Gebühren.",
      "price.free": "Kostenlose Prüfung", "price.f1": "Ihre Google-Sterne und Bewertungen neben den Geschäften in Ihrer Nähe", "price.f2": "Wie schnell Ihre Website auf dem Handy lädt", "price.f3": "Eine Vorschau Ihres Schilds", "price.freecta": "Kostenlos starten",
      "price.rep": "Vollständiger Bericht", "price.r1": "Alles aus der kostenlosen Prüfung", "price.r2": "Die Namen und Bewertungen Ihrer Mitbewerber", "price.r3": "Jedes Problem, das wir auf Ihrer Website gefunden haben", "price.r4": "Ein Schritt-für-Schritt-Plan in einfachen Worten, druckfertig", "price.repcta": "Bericht holen",
      "price.done": "Wir machen es für Sie", "price.kit": "Review Kit", "price.k1": "Der vollständige Bericht", "price.k2": "Ihr Schild mit Ihrem Logo, druckfertig", "price.k3": "Ihre eigene Bewertungsseite, die sich beim Scannen öffnet", "price.k4": "Wir richten Ihr Google-Unternehmensprofil innerhalb von 48 Stunden ein", "price.kitcta": "Review Kit holen",
      "trust.t1": "Sichere Zahlung über Stripe", "trust.t2": "7 Tage Geld-zurück-Garantie", "trust.t3": "Jeder QR-Code vor dem Druck getestet", "trust.t4": "Hält sich an die Bewertungsregeln von Google",
      "faq.h2": "Fragen, die Inhaber uns stellen",
      "faq.q1": "Muss ich mich mit Computern oder SEO auskennen?", "faq.a1": "Nein. Sie geben den Namen Ihres Geschäfts ein, den Rest machen wir. Wenn Sie eine Textnachricht schicken können, können Sie das hier nutzen.",
      "faq.q2": "Was, wenn ein Kunde eine schlechte Bewertung schreibt?", "faq.a2": "Sie geht zu Google wie jede andere Bewertung. Das ist fair, und Google verlangt es so. Antworten Sie höflich und lösen Sie das Problem: Neue Kunden vertrauen einem Geschäft, das antwortet.",
      "faq.q3": "Schreiben Sie Bewertungen für mich?", "faq.a3": "Niemals. Nur Ihre echten Kunden schreiben Bewertungen, mit ihren eigenen Sternen und Worten, direkt bei Google.",
      "faq.q4": "Ist das bei Google erlaubt?", "faq.a4": "Ja. Google erlaubt Ihnen, alle Ihre Kunden um eine Bewertung zu bitten. Verboten sind gefälschte Bewertungen, bezahlte Bewertungen und nur zufriedene Kunden zu fragen. Unser Schild fragt alle auf dieselbe Weise.",
      "faq.q5": "Wie drucke ich das Schild?", "faq.a5": "Sie erhalten eine druckfertige Datei. Drucken Sie sie auf jedem Bürodrucker oder in einer Druckerei, in A5 oder A4, und stellen Sie sie an die Kasse, wo Menschen warten oder bezahlen.",
      "faq.q6": "Was, wenn ich nicht zufrieden bin?", "faq.a6": "Schreiben Sie innerhalb von 7 Tagen an info@dnaweb.ai, und wir erstatten Ihnen den vollen Betrag, ohne Fragen.",
      "foot.about": "Client Reviews QR hilft lokalen Geschäften, mehr ehrliche Google-Bewertungen von den Kunden zu bekommen, die sie schon haben.",
      "foot.dwabout": "Über DNA WEB", "foot.security": "Sicherheit und Vertrauen", "foot.founded": "Gegründet von", "foot.product": "Produkt", "foot.check": "Kostenlose Prüfung", "foot.company": "Unternehmen", "foot.contact": "Kontakt", "foot.mine": "Meine Berichte", "foot.legal": "Rechtliches", "foot.terms": "Nutzungsbedingungen", "foot.privacy": "Datenschutz", "foot.refunds": "Erstattungsrichtlinie",
      "foot.fine": "© 2026 DNA WEB. Die Prüfungen nutzen öffentliche Google-Daten, Ihre Startseite und den PageSpeed-Test von Google. Zahlen sind Beispiele, keine Prognosen. Wir posten nie Bewertungen für Sie: Kunden wählen ihre Sterne selbst bei Google. Google und Google Maps sind Marken der Google LLC; dieser Dienst ist nicht mit Google verbunden. Fotos: Unsplash.",
    },
    uk: {
      title: "Більше відгуків у Google, більше клієнтів · Client Reviews QR",
      "nav.how": "Як це працює", "nav.prices": "Ціни", "nav.faq": "Питання", "nav.lang": "Мова", "nav.login": "Увійти", "nav.signup": "Зареєструватися",
      "hero.h1": "Більше відгуків у Google. Більше клієнтів. Вже сьогодні.",
      "hero.lede": "Невелика табличка з QR-кодом стоїть на вашому прилавку. Клієнти сканують її телефоном і за 30 секунд залишають відгук у Google. Більше відгуків піднімають вас вище в Google Maps, а це приводить до вас нових людей.",
      "hero.label": "Перевірте свій бізнес безкоштовно", "hero.ph": "Назва вашого бізнесу та місто", "hero.cta": "Перевірити мій бізнес",
      "hero.f1": "Безкоштовно", "hero.f2": "30 секунд", "hero.f3": "Без картки",
      "hero.tip": "Можна також вставити посилання з Google Maps.", "hero.example": "Подивитися справжній приклад",
      "mock.q": "Як вам візит?", "mock.pick": "Оберіть зірки", "mock.btn": "Опублікувати в Google",
      "hero.cap": "Ваша табличка на прилавку. Клієнти скануютьь, обирають зірки й публікують у Google.",
      "gain.h2": "Чому відгуки приносять вам гроші",
      "gain.s1": "Більше відгуків", "gain.p1": "Більшість ваших клієнтів задоволені. Вони просто не думають про те, щоб написати. Табличка нагадує їм у слушний момент, коли вони чекають або платять.",
      "gain.s2": "Вище в Google Maps", "gain.p2": "Google частіше показує заклади з більшою кількістю свіжих відгуків. Коли хтось поруч шукає «кав'ярня» чи «перукарня», ви з'являєтеся раніше за інших.",
      "gain.s3": "Приходить більше людей", "gain.p3": "Люди обирають місце з більшою кількістю зірок і відгуків. Більше відвідувань означає більше продажів, щодня, без оплати реклами.",
      "gain.exh": "Простий приклад",
      "gain.ex": "Кав'ярня обслуговує 150 клієнтів на день. Якщо лише 1 з 50 відсканує табличку й залишить відгук, це близько 3 нових відгуків на день, або приблизно 90 на місяць. Більшість сусідніх закладів отримують менше 5 нових відгуків на місяць.",
      "gain.exfine": "Ілюстрація ідеї, а не обіцянка. Результати залежать від ваших клієнтів і від того, де стоїть табличка.",
      "fair.h2": "Кожен клієнт ставить ті зірки, які хоче",
      "fair.p1": "5 зірок чи 1 зірка, кожен відгук іде прямо в Google. Ми ніколи не пишемо відгуків, не приховуємо поганих і нікого не відфільтровуємо. Цього вимагають правила Google, і саме це робить ваш рейтинг переконливим для нових клієнтів.",
      "fair.p2": "Перемагає хороший бізнес з багатьма чесними відгуками. Рідкісний поганий відгук із ввічливою відповіддю показує людям, що вам не байдуже.",
      "how.h2": "Як це працює",
      "how.s1": "Перевірте свій бізнес", "how.p1": "Введіть назву свого бізнесу. За 30 секунд ми покажемо ваші зірки й відгуки в Google поряд із сусідніми закладами, а також як швидко ваш сайт відкривається на телефоні. Безкоштовно.",
      "how.s2": "Отримайте табличку", "how.p2": "Ваш логотип на табличці, готовій до друку. Ми перевіряємо QR-код перед друком, щоб він працював завжди.",
      "how.s3": "Поставте її на прилавок", "how.p3": "Клієнти скануютьь, обирають зірки й публікують у Google. З Review Kit ми також налаштуємо ваш профіль компанії в Google.",
      "how.cta": "Перевірити мій бізнес безкоштовно",
      "made.h2": "Для кожного магазину, кав'ярні, салону й клініки", "made.p": "Якщо люди знаходять вас у Google Maps, табличка для відгуків працює на вас. У будь-якій країні, будь-якою мовою.",
      "price.h2": "Що ви платите: один раз, без підписки", "price.sub": "Ціни в доларах США. Одна оплата. Без щомісячних платежів.",
      "price.free": "Безкоштовна перевірка", "price.f1": "Ваші зірки й відгуки в Google поряд із сусідніми закладами", "price.f2": "Як швидко ваш сайт відкривається на телефоні", "price.f3": "Попередній перегляд вашої таблички", "price.freecta": "Почати безкоштовно",
      "price.rep": "Повний звіт", "price.r1": "Усе з безкоштовної перевірки", "price.r2": "Назви та рейтинги ваших конкурентів", "price.r3": "Кожна проблема, яку ми знайшли на вашому сайті", "price.r4": "Покроковий план простими словами, готовий до друку", "price.repcta": "Отримати звіт",
      "price.done": "Ми зробимо це за вас", "price.kit": "Review Kit", "price.k1": "Повний звіт", "price.k2": "Табличка з вашим логотипом, готова до друку", "price.k3": "Ваша власна сторінка відгуків, що відкривається після сканування", "price.k4": "Ми налаштуємо ваш профіль компанії в Google протягом 48 годин", "price.kitcta": "Отримати Review Kit",
      "trust.t1": "Безпечна оплата через Stripe", "trust.t2": "Повернення коштів протягом 7 днів", "trust.t3": "Кожен QR-код перевірено перед друком", "trust.t4": "Відповідає правилам Google щодо відгуків",
      "faq.h2": "Питання, які нам ставлять власники",
      "faq.q1": "Чи треба розумітися на комп'ютерах або SEO?", "faq.a1": "Ні. Ви вводите назву бізнесу, решту робимо ми. Якщо ви вмієте надіслати повідомлення, ви впораєтеся.",
      "faq.q2": "А якщо клієнт залишить поганий відгук?", "faq.a2": "Він іде в Google, як і всі інші. Це чесно, і цього вимагає Google. Відповідайте ввічливо й виправте проблему: нові клієнти довіряють бізнесу, який відповідає.",
      "faq.q3": "Ви пишете відгуки за мене?", "faq.a3": "Ніколи. Відгуки пишуть лише ваші справжні клієнти, зі своїми зірками й своїми словами, прямо в Google.",
      "faq.q4": "Чи дозволяє це Google?", "faq.a4": "Так. Google дозволяє просити відгук у всіх ваших клієнтів. Заборонено фальшиві відгуки, оплату за відгуки та прохання лише до задоволених клієнтів. Наша табличка просить усіх однаково.",
      "faq.q5": "Як надрукувати табличку?", "faq.a5": "Ви отримаєте файл, готовий до друку. Надрукуйте його на будь-якому принтері або в друкарні, у форматі A5 чи A4, і поставте біля каси, де люди чекають або платять.",
      "faq.q6": "А якщо мені не сподобається?", "faq.a6": "Напишіть на info@dnaweb.ai протягом 7 днів, і ми повністю повернемо кошти без зайвих питань.",
      "foot.about": "Client Reviews QR допомагає місцевим бізнесам отримувати більше чесних відгуків у Google від клієнтів, які в них уже є.",
      "foot.dwabout": "Про DNA WEB", "foot.security": "Безпека та довіра", "foot.founded": "Засновник", "foot.product": "Продукт", "foot.check": "Безкоштовна перевірка", "foot.company": "Компанія", "foot.contact": "Зв'язатися з нами", "foot.mine": "Мої звіти", "foot.legal": "Правова інформація", "foot.terms": "Умови користування", "foot.privacy": "Політика конфіденційності", "foot.refunds": "Політика повернення коштів",
      "foot.fine": "© 2026 DNA WEB. Перевірки використовують публічні дані Google, вашу головну сторінку й тест PageSpeed від Google. Цифри є прикладами, а не прогнозами. Ми ніколи не публікуємо відгуки за вас: клієнти самі обирають зірки в Google. Google і Google Maps є торговими марками Google LLC; цей сервіс не пов'язаний з Google. Фото: Unsplash.",
    },
    zh: {
      title: "更多 Google 评价，更多顾客 · Client Reviews QR",
      "nav.how": "使用方法", "nav.prices": "价格", "nav.faq": "常见问题", "nav.lang": "语言", "nav.login": "登录", "nav.signup": "注册",
      "hero.h1": "更多 Google 评价，更多顾客，今天就开始。",
      "hero.lede": "在您的柜台上放一块带二维码的小牌子。顾客用手机扫一扫，30 秒就能在 Google 上留下评价。评价越多，您在 Google 地图上的排名越靠前，就会有更多新顾客上门。",
      "hero.label": "免费检查您的店铺", "hero.ph": "店铺名称和城市", "hero.cta": "检查我的店铺",
      "hero.f1": "免费", "hero.f2": "30 秒", "hero.f3": "无需银行卡",
      "hero.tip": "也可以粘贴您的 Google 地图链接。", "hero.example": "查看真实示例",
      "mock.q": "您这次的体验如何？", "mock.pick": "点选您的星级", "mock.btn": "发布到 Google",
      "hero.cap": "柜台上的牌子。顾客扫码，自己选择星级，然后发布到 Google。",
      "gain.h2": "为什么评价能为您带来收入",
      "gain.s1": "更多评价", "gain.p1": "大多数顾客都很满意，只是想不到去写评价。牌子会在合适的时候提醒他们，比如在等待或付款时。",
      "gain.s2": "Google 地图排名更靠前", "gain.p2": "Google 更常展示近期评价更多的商家。当附近有人搜索“咖啡馆”或“理发店”时，您会排在别人前面。",
      "gain.s3": "更多人进店", "gain.p3": "人们会选择星级更高、评价更多的地方。进店的人越多，每天的销售就越多，而且不用花钱打广告。",
      "gain.exh": "一个简单的例子",
      "gain.ex": "一家咖啡馆每天接待 150 位顾客。只要每 50 人中有 1 人扫码留下评价，每天就有大约 3 条新评价，每月约 90 条。附近大多数店铺每月的新评价不到 5 条。",
      "gain.exfine": "这只是说明思路的例子，并非承诺。实际效果取决于您的顾客以及牌子摆放的位置。",
      "fair.h2": "每位顾客给出自己想给的星级",
      "fair.p1": "无论 5 星还是 1 星，每条评价都直接发布到 Google。我们从不代写评价，从不隐藏差评，也从不筛选顾客。这是 Google 规则的要求，也正是让新顾客相信您评分的原因。",
      "fair.p2": "拥有大量真实评价的好店铺会胜出。偶尔的差评，礼貌地回复，反而让人看到您的用心。",
      "how.h2": "使用方法",
      "how.s1": "检查您的店铺", "how.p1": "输入店铺名称。30 秒内，我们会展示您的 Google 星级和评价，并与附近店铺对比，还会告诉您网站在手机上的打开速度。免费。",
      "how.s2": "获取您的牌子", "how.p2": "印有您标志的牌子，可直接打印。打印前我们会测试二维码，确保始终可用。",
      "how.s3": "放在柜台上", "how.p3": "顾客扫码，自己选择星级，然后发布到 Google。选择 Review Kit，我们还会为您设置 Google 商家资料。",
      "how.cta": "免费检查我的店铺",
      "made.h2": "适合每一家商店、咖啡馆、美发店和诊所", "made.p": "只要顾客能在 Google 地图上找到您，评价牌就能为您带来效果。任何国家，任何语言。",
      "price.h2": "您需要支付的费用：一次性，无订阅", "price.sub": "价格以美元计。一次付清，无月费。",
      "price.free": "免费检查", "price.f1": "您的 Google 星级和评价，与附近店铺对比", "price.f2": "您的网站在手机上的打开速度", "price.f3": "评价牌预览", "price.freecta": "免费开始",
      "price.rep": "完整报告", "price.r1": "包含免费检查的全部内容", "price.r2": "竞争对手的名称和评分", "price.r3": "我们在您网站上发现的所有问题", "price.r4": "通俗易懂的分步计划，可直接打印", "price.repcta": "获取报告",
      "price.done": "我们帮您完成", "price.kit": "Review Kit", "price.k1": "完整报告", "price.k2": "印有您标志的评价牌，可直接打印", "price.k3": "顾客扫码后打开的专属评价页面", "price.k4": "48 小时内为您设置 Google 商家资料", "price.kitcta": "获取 Review Kit",
      "trust.t1": "通过 Stripe 安全付款", "trust.t2": "7 天无理由退款", "trust.t3": "每个二维码打印前均经过测试", "trust.t4": "遵守 Google 评价规则",
      "faq.h2": "店主常问的问题",
      "faq.q1": "我需要懂电脑或 SEO 吗？", "faq.a1": "不需要。您只需输入店铺名称，其余由我们完成。会发短信，就会用。",
      "faq.q2": "如果顾客留下差评怎么办？", "faq.a2": "差评和其他评价一样发布到 Google。这是公平的，也是 Google 的要求。礼貌回复并解决问题：新顾客更信任会回应的商家。",
      "faq.q3": "你们会替我写评价吗？", "faq.a3": "绝不会。只有您的真实顾客才会写评价，用他们自己的星级和自己的话，直接在 Google 上发布。",
      "faq.q4": "Google 允许这样做吗？", "faq.a4": "允许。Google 允许您邀请所有顾客写评价。Google 禁止的是虚假评价、花钱买评价，以及只邀请满意的顾客。我们的牌子以同样的方式邀请每一个人。",
      "faq.q5": "怎么打印牌子？", "faq.a5": "您会收到可直接打印的文件。用任何办公打印机或在打印店打印，A5 或 A4 均可，放在收银台旁边，也就是顾客等待或付款的地方。",
      "faq.q6": "如果我不满意怎么办？", "faq.a6": "7 天内发送邮件至 info@dnaweb.ai，我们将全额退款，不问理由。",
      "foot.about": "Client Reviews QR 帮助本地商家从现有顾客那里获得更多真实的 Google 评价。",
      "foot.dwabout": "关于 DNA WEB", "foot.security": "安全与信任", "foot.founded": "创始人", "foot.product": "产品", "foot.check": "免费检查", "foot.company": "公司", "foot.contact": "联系我们", "foot.mine": "我的报告", "foot.legal": "法律信息", "foot.terms": "服务条款", "foot.privacy": "隐私政策", "foot.refunds": "退款政策",
      "foot.fine": "© 2026 DNA WEB。检查使用 Google 公开数据、您的网站首页以及 Google 的 PageSpeed 测试。数字仅为示例，并非预测。我们从不替您发布评价：顾客在 Google 上自行选择星级。Google 和 Google 地图是 Google LLC 的商标；本服务与 Google 无关联。照片：Unsplash。",
    },
  };
  const LANGS = ["en", "pt", "es", "fr", "de", "uk", "zh"];
  const en = {};
  let enTitle = "";

  function pick() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && LANGS.includes(q)) return q;
    try { const s = localStorage.getItem("crq.lang"); if (s && LANGS.includes(s)) return s; } catch (e) {}
    for (const n of navigator.languages || [navigator.language || "en"]) {
      const c = String(n).slice(0, 2).toLowerCase();
      if (LANGS.includes(c)) return c;
    }
    return "en";
  }

  function apply(lang) {
    const d = L[lang] || {};
    document.querySelectorAll("[data-t]").forEach((el) => {
      const k = el.dataset.t;
      if (!(k in en)) en[k] = el.textContent;
      el.textContent = d[k] || en[k];
    });
    document.querySelectorAll("[data-t-ph]").forEach((el) => {
      const k = el.dataset.tPh;
      if (!(k in en)) en[k] = el.getAttribute("placeholder") || "";
      el.setAttribute("placeholder", d[k] || en[k]);
    });
    if (!enTitle) enTitle = document.title;
    document.title = d.title || enTitle;
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
    const sel = document.getElementById("langPick");
    if (sel) sel.value = lang;
  }

  // Translate as the page is parsed (index.html calls crqI18n.now() right after the hero and the
  // footer), so a visitor never sees English first and then watches the page jump to their language.
  const lang = pick();
  let wired = false;
  function now() { if (lang !== "en") apply(lang); else { const sel = document.getElementById("langPick"); if (sel) sel.value = "en"; } }
  function start() {
    now();
    const sel = document.getElementById("langPick");
    if (sel && !wired) {
      wired = true;
      sel.addEventListener("change", () => {
        try { localStorage.setItem("crq.lang", sel.value); } catch (e) {}
        apply(sel.value);
      });
    }
  }
  window.crqI18n = { now };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
