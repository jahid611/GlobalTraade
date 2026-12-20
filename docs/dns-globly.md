# Réglages DNS de globly.fr

Domaine acheté chez one.com (commande 10769170, décembre 2026).

## Envoi des mails (Resend, région Irlande eu-west-1)

Ajoutés chez one.com et vérifiés par Resend le 19/12/2026. Premier mail de test
remis le même jour (expéditeur `Globly <notifications@globly.fr>`).

| Type | Nom | Valeur |
|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC2vl2IvW13Ilfxxve3jwextUlfl0XllKXPa+nQvN1+Eb0YZhW4/rPgX9dZRn1Ib8zrBfByuGG8FfrU+UPvUXPL1zbUPN6b/lXVB580CMxYvrQRSITLJ2VXEshZQbXGALJ/hKW2EAOBSbUmNdbLn7qdqYF9kN6/pb1SPulwxY61jQIDAQAB` |
| CNAME | `rsend` | `rsend-euw1.forge.rmta.net` |
| CNAME | `send` | `send.forge.rmta.net` |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

Pas d'enregistrement MX vers Resend : la réception des mails sur globly.fr
n'est pas confiée à Resend.

## Site (Vercel, projet `globaltrade`)

À ajouter quand le compte Vercel sera débloqué (il renvoie l'erreur 402
« fair use limits ») :

| Type | Nom | Valeur |
|---|---|---|
| A | `@` | `76.76.21.21` |
| CNAME | `www` | `cname.vercel-dns.com` |

Vérifier ces valeurs dans Vercel au moment d'ajouter le domaine : Vercel peut
en proposer d'autres.

## Prospection : sous-domaine séparé (à faire)

Les mails de prospection (formule Business, fonction `send-prospect-email`) ne doivent pas partir
du même domaine que les mails du site (inscription, codes, notifications) : si des destinataires
les signalent comme indésirables, seule la réputation du sous-domaine en souffre.

1. Dans Resend : **Domains > Add domain** `prospection.globly.fr` (région Irlande eu-west-1).
2. Chez le registraire de globly.fr, ajouter les enregistrements que Resend affiche pour ce
   sous-domaine (comme pour globly.fr ci-dessus : TXT DKIM `resend._domainkey.prospection` et les
   CNAME d'envoi, tels que Resend les donne), puis attendre la vérification.
3. Ajouter un DMARC propre au sous-domaine : TXT `_dmarc.prospection` =
   `v=DMARC1; p=quarantine; rua=mailto:contact@globly.fr`.
4. Dans Supabase > Edge Functions > Secrets :
   - `PROSPECT_FROM` = `prospection@prospection.globly.fr` (le nom affiché est celui du membre, « via Globly ») ;
   - `EMAIL_LINK_SECRET` = une longue chaîne aléatoire (liens de désinscription en un clic) ;
   - `EMAIL_POSTAL_ADDRESS` = l'adresse postale de la société, dès qu'elle existe (pied des mails de prospection).

Tant que `PROSPECT_FROM` n'est pas posé, la prospection part de l'adresse des mails du site
(un avertissement est écrit dans les journaux de la fonction).
