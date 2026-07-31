# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository status

This repository currently contains **no source code** — only two French-language specification/prompt documents:

- `CC_Booking.md` — Cahier des charges (project brief): vision, scope, functional specs, business model.
- `Prompt_Booking.md` — The technical prompt/instructions intended to drive implementation of the MVP.

There is no build system, package manager, test runner, or application code yet. There are no commands to run, lint, or test. When implementation begins, this file should be updated with real build/lint/test commands and actual architecture notes derived from the code — do not invent them before the code exists.

## Project: BookingCi (provisional name)

A SaaS platform to digitize appointment booking for beauty, health, and service professionals in Côte d'Ivoire, replacing manual WhatsApp-based scheduling. The core value proposition is reducing no-shows (>80% target reduction) by requiring a mandatory Mobile Money deposit (acompte) at booking time, plus automated reminders.

### Mandated tech stack (per `Prompt_Booking.md`)

- **Framework**: Next.js (App Router, React, TypeScript)
- **Styling**: Tailwind CSS — mobile-first, minimal/fast-loading (target: 3G/4G networks in Côte d'Ivoire)
- **Database & Auth**: Supabase (PostgreSQL, Realtime for live slot availability, Row Level Security)
- **Payments**: Modular architecture for a local Mobile Money aggregator (Paystack or CinetPay) supporting Wave, Orange Money, MTN MoMo, Moov Money
- **Messaging**: WhatsApp Business API (e.g. Twilio or Meta direct) and a local SMS gateway, for confirmations and reminders (24h/2h before appointment)

### Three-space architecture

The platform is explicitly designed as three distinct spaces sharing one backend:

1. **Client (public, mobile-first, no heavy signup)** — `/booking/[businessSlug]`: browse a provider's services/prices/photos, pick a service + optional staff member + time slot in real time, enter phone number, pay the deposit via Mobile Money, get instant booking confirmation.
2. **Professional dashboard (Business)** — calendar views (day/week/month) with color-coded statuses (Confirmé, En attente, Annulé, Terminé); manual/walk-in booking entry; service & pricing config including deposit percentage (e.g. 30/50/100%); cancellation policy config (e.g. deposit forfeited if cancelled <12h before); staff/schedule management; deposit and payout tracking (request payouts to Mobile Money or bank).
3. **Super Admin** — subscription plan management (freemium+commission vs. monthly/annual subscription), professional account activation/verification, SaaS analytics (MRR, transaction volume, booking count).

### Core domain entities (planned DB schema — not yet created)

`profiles`, `businesses`, `services`, `bookings`, `payments`, `cancellations`.

### Key workflows to implement

- **Booking + deposit payment**: client picks service (sees total price and required deposit) → picks slot → enters phone number → Mobile Money payment → on success, slot is locked and booking status becomes "Confirmé".
- **Cancellation/refund**: client cancels >24h before → status "Annulé" + deposit refunded (or credited as an avoir); client cancels <24h or no-show → deposit forfeited to the professional; professional-initiated cancellation → automatic full refund to client.
- **Reschedule**: client or professional moves the booking to a new available slot without re-charging the deposit.

### Development approach (per `Prompt_Booking.md`)

The original prompt instructs an incremental approach: build step by step, write unit and integration tests, validate tests before moving to the next step, and ask clarifying questions when requirements are ambiguous. The suggested starting point was (1) the Supabase/Postgres schema for the entities above, then (2) the client-facing `/booking/[businessSlug]` Next.js page. Follow this incremental, test-then-proceed style for new work in this repo unless the user directs otherwise.
