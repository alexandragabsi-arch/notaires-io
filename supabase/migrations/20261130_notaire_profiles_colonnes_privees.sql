-- À appliquer APRÈS le déploiement du code qui ne lit plus ces colonnes avec la clé publique.
-- La clé anonyme ne doit plus pouvoir lire l'e-mail ni l'identifiant Stripe des notaires.
REVOKE SELECT (email, stripe_customer_id) ON public.notaire_profiles FROM anon;
