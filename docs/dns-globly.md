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
