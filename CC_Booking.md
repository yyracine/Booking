

1. Présentation du Projet & Obectifs
Nom provisoire : BookingCi

Vision : Digitaliser et automatiser la prise de rendez-vous pour les professionnels de la beauté, de la santé et du service en Côte d'Ivoire.

Problème à résoudre : La gestion manuelle sur WhatsApp entraîne des oublis de rendez-vous, une perte de temps administrative et une absence d'engagement financier des clients (fort taux de no-show).

Objectif principal : Réduire de plus de 80 % le taux de rendez-vous manqués grâce à l'acompte obligatoire par Mobile Money et au rappel automatique.

2. Périphérie & Architecture de la Plateforme
Le SaaS est composé de trois espaces distincts :

Application Web Client (Public) : Interface fluide (mobile-first) sans obligation de télécharger une application lourde.

Espace Professionnel / Dashboard (Business) : Interface de gestion des agendas, des prestations et des paiements.

Espace Administration (Super Admin) : Gestion de la plateforme par votre équipe (abonnements, métriques, support).

3. Spécifications Fonctionnelles
A. Côté Client (Utilisateur Final)
Recherche & Fiche Prestataire :

Consultation du catalogue de services, tarifs, durées et photos de réalisations.

Géolocalisation ou sélection du quartier (Cocody, Marcory, Yopougon, etc.).

Module de Réservation :

Sélection du service, de l'intervenant (optionnel) et du créneau horaire disponible en temps réel.

Paiement de l'Acompte (Mobile Money) :

Intégration des paiements via un agrégateur local (Paystack, CinetPay, Bizao, etc.) pour supporter Wave, Orange Money, MTN MoMo et Moov Money.

Validation instantanée et génération du reçu de réservation.

Notifications & Rappels :

Confirmation immédiate et rappels automatiques (ex: 24h et 2h avant le RDV) par WhatsApp ou SMS.

B. Côté Professionnel (Salon, Spa, Clinique, Consultant)
Gestion du Calendrier & Rendez-vous :

Vue par jour, semaine ou mois avec code couleur par statut (Confirmé, En attente, Annulé, Terminé).

Possibilité d'ajouter des rendez-vous pris sur place ou par téléphone (walk-ins).

Configuration de l'Offre & Des Règles de Réservation :

Définition des services, tarifs, durées et pauses.

Réglage du pourcentage d'acompte (ex: 30 %, 50 % ou 100 %).

Politique d'annulation (ex: acompte non remboursable si annulation < 12h).

Gestion d'Équipe & Horaires :

Plages horaires d'ouverture et affectation des employés aux services.

Portefeuille & Versements (Payouts) :

Suivi des acomptes collectés.

Demande de versement des fonds vers le compte Mobile Money ou bancaire de l'entreprise.

C. Côté Super Administrateur (Votre Vue)
Gestion des Abonnements (Modèle SaaS) :

Définition des formules (ex: Freemium avec commissions, ou Abonnement mensuel / annuel).

Gestion des Clients & Prestataires : Activation, suspension ou vérification des comptes pros.

Analytics SaaS : Suivi du MRR (revenu mensuel récurrent), volume total de transactions, nombre de réservations.

4. Spécifications Techniques & Recommandations
Interface Utilisateur (UI/UX) : Conçue en Mobile-First, très épurée, avec un temps de chargement minimal adapté aux réseaux mobiles locaux (3G/4G).

Intégrations Clés :

Paiements : Agrégateur local supportant Wave, Orange, MTN, Moov.

Messagerie : API WhatsApp Business (ex: via Twilio, Meta API direct, ou solutions tierces) et Gateway SMS local.

Sécurité & Données :

Authentification sécurisée (Numéro de téléphone avec OTP ou Email/Mot de passe).

Chiffrement des données sensibles et conformité avec les réglementations sur la protection des données personnelles (ARTCI en Côte d'Ivoire).

5. Stratégie de Lancement & Modèle Économique (Propositions)
Modèle Économique Conseillé
Commission sur Acompte : Pour démarrer facilement sans barrière à l'entrée (ex: 5% à 10% sur chaque réservation).

Abonnement Mensuel Pro : Une fois le service adopté (ex: 15.000 FCFA à 35.000 FCFA / mois selon le nombre d'employés et fonctionnalités avancées).

Facteurs Clés de Succès en Côte d'Ivoire
Simplicité WhatsApp : Les clients aiment réserver vite. Si possible, permettez un lien direct type votre-saas.ci/salon-x que le professionnel peut mettre en bio Instagram ou envoyer sur WhatsApp.

L'adoption de Wave & MoMo : L'expérience de paiement doit se faire en moins de 3 clics pour éviter l'abandon de panier.