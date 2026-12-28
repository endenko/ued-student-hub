---
title: UED Calculate – Architecture Vault Index
date: 2026-12-25
tags:
  - uedcalculate
  - architecture
  - ued
  - pwa
aliases:
  - Index
  - Home
---

# UED Calculate — Smart Student Academic Companion

> [!abstract] Product Vision
> **Học tập thông minh. Quản lý chủ động. Tốt nghiệp đúng hạn.**
> Mobile-first, Local-first Progressive Web App (PWA) transformed from `endenko/CaculateGradeUED` for students of **Trường Đại học Sư phạm – Đại học Đà Nẵng (UED)**.

## Vault Navigation

1. [[01-Repository-Audit-and-Feature-Mapping|01. Repository Audit & Feature Mapping]] — Existing Python/JS modules, Graphify community overview, and reuse matrix.
2. [[02-System-and-Data-Architecture|02. System & Data Architecture]] — Local-first IndexedDB (11 stores) + SQLite catalog split, Decimal regulation engine, and Mermaid architecture diagrams.
3. [[03-API-Contracts-and-Risks|03. API Contracts & Technical Risks]] — Unified `/api/ocr/*`, `/api/academic/*`, `/api/timetable`, `/api/examinations`, `/api/reminders`, and serverless/iOS constraints.
4. [[04-Test-Report-and-Deployment|04. Test Report & Deployment]] — Automated pytest, OCR QA suite, JS-Python parity, Playwright E2E, GitHub push, and Vercel live deployment URL.
5. [[05-Capacitor-Mobile-Guide|05. Capacitor Mobile Packaging Guide]] — Android & iOS native wrapper setup (`capacitor.config.json`, `package.json`).
6. [[06-OCR-Benchmark-and-Student-Features|06. OCR Benchmark & Student Features]] — Real-image OCR benchmark, `/api/ocr/auto`, Batch OCR Queue, IndexedDB v2 (`study_sessions`, `attendance_logs`), Study Hub, and offline QR share cards.
7. [[07-Focus-Lock-and-UED-Campus-Map|07. Deep Focus 40-20, Focus Lock & UED Campus Map]] — Focus Lock DND, 40-20 timer, fullscreen overlay, offline ambient sound, UED 459 Tôn Đức Thắng campus map & room decoder (`room_notes` v3), and pre-class room notifications.
8. [[08-Flashcards-Quick-Search-and-Registration|08. Flashcards, Quick Search & Roadmap Registration]] — IndexedDB v4 `flashcards`, `Ctrl+K` global search, live topbar Focus Lock pill, pre-class alert lead selector, and 1-click CTĐT course registration.
9. [[09-Credit-Planner-and-Theme-System|09. Smart Credit Planner & Theme System]] — `POST /api/academic/planner/recommend`, IndexedDB v5 `credit_plans`, 6 color palettes + custom hex picker, and Light/Dark/System modes.
10. [[10-MongoDB-Atlas-Migration|10. MongoDB Atlas (PyMongo) Migration]] — Full server DB migration from SQLite to MongoDB Atlas with zero-crash fallback, `seed_db.py` CLI, and 4 indexed collections.

11. [[11-Student-Hub-Roles-and-Server|11. Student Hub: ba vai trò và máy chủ 1000 người]] — Bản đồ tệp, quyền của từng vai trò, dữ liệu trên máy chủ, sức chịu tải. **Đọc ghi chú này trước khi sửa phần Student Hub.**

## Core Design Principles

- **Local-First & Zero Account**: All student records live in browser `IndexedDB` (`ued_calculate_db`). SQLite serves read-only UED course catalog & CTĐT curriculum data.
- **No Unconfirmed Auto-Save**: Every OCR workflow lands in an editable review screen with confidence badges and catalog matching before saving.
- **GPA ≠ CPA**: Semester GPA is strictly credit-weighted within one semester; cumulative CPA is strictly credit-weighted across deduplicated course attempts under the cohort's UED regulation (never averaging semester GPAs).
- **Exact Study Weeks**: Timetable OCR preserves sparse week arrays (e.g., `[2, 3, 4, 6, 7, 8, 10]`) instead of assuming continuous weekly attendance.
- **Screenshot/Camera Input Only**: Respects iOS/Android OS sandboxing — never attempts to read other apps' screens directly.

## Implementation Roadmap Status

- [x] Phase 1: Repository Inspection & Architecture (`graphify-out/` + `docs/obsidian/`)
- [x] Phase 2: UI/UX Foundation (`Be Vietnam Pro`, `#2455D6` / `#FFE45C` design tokens, Desktop Sidebar + Mobile Bottom Nav)
- [x] Phase 3: PWA & Local Data Infrastructure (Manifest, SW v3, 11-store IndexedDB, Decimal calc engine, Backup/Restore)
- [x] Phase 4: Multi-Type OCR Smart Engine (Timetable, Exam, Transcript, GPA/CPA Summary, Component Scores)
- [x] Phase 5: Timetable Management (Week-bar strip, Day/Week/Semester, Conflict Detection, ICS)
- [x] Phase 6: Examination Management (List/Countdown/Week/Month, Overlap warnings, Multi-lead reminders)
- [x] Phase 7: Semester & GPA/CPA Management (Multi-semester scope, SVG Gauge, Charts, Retake rules)
- [x] Phase 8: What-If Simulation & Academic Roadmap (4 simulation modes, UED CTĐT progress)
- [x] Phase 9: Student Productivity & Settings (Deadlines, Notifications, DRL TT16, Newsfeed, Export/Import)
- [x] Phase 10: Automated QA, E2E Scenarios, GitHub Push & Vercel Live Deployment
