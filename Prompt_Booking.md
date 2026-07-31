
Tu es un développeur Full-Stack Senior expert en Next.js, Supabase et SaaS micro-services, spécialisé dans les plateformes d'agendas et de paiement en ligne pour les marchés émergents.

Je veux créer le MVP (Minimum Viable Product) d'une plateforme SaaS de prise de rendez-vous et de réservation en ligne dédiée aux professionnels de la beauté, de la santé et du service en Côte d'Ivoire.

---

### 1. STACK TECHNIQUE IMPOSÉE
- Framework Frontend/Backend : Next.js (App Router, React, TypeScript)
- Styling : Tailwind CSS (Mobile-First, design ultra-épuré et performant)
- Database & Auth : Supabase (PostgreSQL avec Realtime pour la gestion des créneaux, Row Level Security)
- Paiements : Architecture modulable pour agrégateur Mobile Money (Paystack / CinetPay)

---

### 2. ARCHITECTURE DE L'APPLICATION (3 ESPACES)

1. Espace Client (Mobile-First / Sans inscription lourde) :
   - Fiche du prestataire (Services, durées, tarifs, montant de l'acompte).
   - Sélecteur de date et créneaux disponibles en temps réel.
   - Formulaire rapide (Nom, Prénom, Numéro de téléphone Mobile Money).
   - Intégration / Simulation du paiement d'acompte (Wave, Orange Money, MTN MoMo).
   - Page de confirmation de RDV avec options d'annulation/report.

2. Espace Professionnel (Dashboard Business) :
   - Vue Agenda (Jour / Semaine / Mois) avec statuts des RDV (Confirmé, En attente, Annulé, Terminé).
   - Configuration des prestations (Durée, Prix total, Pourcentage d'acompte exigé).
   - Gestion des disponibilités (Horaires d'ouverture, pauses).
   - Suivi des acomptes collectés et historique des transactions.

3. Espace Administration (Super Admin) :
   - Tableau de bord des métriques clé (Nombre de réservations, Volume Mobile Money transité, Nombre de comptes pros).
   - Activation / Validation des comptes professionnels.

---

### 3. WORKFLOWS CLÉS À IMPLÉMENTER

A. Parcours Réservation & Paiement d'Acompte :
1. Le client choisit le service (ex: 15.000 FCFA total) et voit l'acompte exigé (ex: 5.000 FCFA).
2. Le client choisit le créneau disponible.
3. Le client entre son numéro de téléphone.
4. Redirection / Simulation du paiement de l'acompte par Mobile Money.
5. Une fois le paiement validé, le créneau est verrouillé et le statut passe à "Confirmé".

B. Parcours Annulation & Remboursement :
1. Annulation à plus de 24h du RDV : Le statut passe à "Annulé" et le système déclenche le remboursement de l'acompte (ou génère un bon d'avoir).
2. Annulation à moins de 24h ou No-Show : L'acompte est retenu pour le professionnel.
3. Annulation par le Professionnel : Remboursement intégral automatique au client.

C. Parcours Report de RDV :
1. Le client ou le pro déplace la réservation sur un nouveau créneau disponible sans ré-exiger d'acompte.

---

### 4. TON TRAVAIL ACTUEL
Pour commencer :
1. Génère le schéma de base de données PostgreSQL / Supabase complet (Tables : `profiles`, `businesses`, `services`, `bookings`, `payments`, `cancellations`).
2. Génère le code de la page client de réservation Next.js (`/booking/[businessSlug]`) avec sélection du service, choix du créneau et récapitulatif de l'acompte Mobile Money.
3. Travaille étape par étape, fait des tests unitaires et des tests d'intégration. Une fois les tests validés passe à l'étape suivante.
4. Pose moi des questions si tu as besoin d'information pour continuer.
