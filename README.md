# Arslan AI Personal Assistant

Read these two files, in order:

1. **PHASE1_PLAN.md** — architecture, database design, tool list,
   approval-level matrix, screen map, and integration flows. Reference
   doc, not something you need to action.
2. **SETUP_STEPS.md** — the actual numbered steps to get this running,
   and an accurate "what's real vs. what's next" status. **Start here.**

## What this is

A mobile-first PWA business assistant: chat or speak to it in English,
Urdu, or Roman Urdu, and it manages customers, invoices (with PDF
generation), WhatsApp replies, Gmail, and Google Sheets through Claude's
tool-use — with server-enforced approval gates before anything is
actually sent, and a full audit log of every action taken.

Real accounts required to reach full functionality: Supabase (free),
Vercel (free), Anthropic API (pay-as-you-go), Google Cloud (free), and a
Meta Business + WhatsApp Business account (free, but needs identity
verification with Meta). SETUP_STEPS.md walks through each one.
