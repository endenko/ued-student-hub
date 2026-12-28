# Graph Report - ued-student-hub  (2026-12-28)

## Corpus Check
- 195 files · ~286,874 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 35 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 3)

## Summary
- 3518 nodes · 9483 edges · 178 communities (139 shown, 39 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 248 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `86abeba1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- hub.py
- chart.umd.min.js
- cv2
- engines.py
- Js
- _col
- esc
- api_v2.py
- putItem
- icon
- Ns
- db.py
- app.py
- va
- grade-forms.js
- $n
- Zt
- browser_roles.js
- json
- boards.js
- a
- re
- _run_ocr_file
- timetable.js
- studio.js
- n
- summarize
- An
- no
- script.js
- solver.py
- study-hub.js
- advising.py
- NativeBridge.java
- calendar_feed.py
- _run_ocr_file
- newsfeed.py
- _LocalMongoCollection
- options
- export_xlsx.py
- renderCreditPlanner
- OcrQueue
- environment
- hub.js
- advise.js
- renderOcrCenter
- package.json
- tn
- Properties
- Resources
- Statement
- routes.py
- Nguồn quy chế UED/ĐHĐN, năm học 2025–2026
- .ok
- HubTests
- Properties
- summarize
- cpa_outlook
- crop.js
- rs
- jn
- Properties
- rapid_words
- assistant-brain.js
- portfolio.js
- hub_auth.py
- mongo
- Properties
- run.py
- calc-engine.js
- round1
- prepare
- user-data.sh
- transcript-import.js
- test_hub_risk.py
- ocr
- steps
- UED Student Hub
- services
- HubError
- js
- Eo
- ci.yml
- Properties
- academics-ui.js
- En
- hub_conduct.py
- proxy
- SecurityGroupIngress
- grade-ocr
- jobs
- theme.js
- test_student_plan.py
- s
- LocalOCR.py
- renderSimulator
- on
- with
- ApiV2Tests
- healthcheck
- VpcId
- risk-engine.js
- schedule-ui.js
- _this
- browser_workflow.js
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- RoleTests
- db.py
- OcrRouteTests
- app.py
- MainActivity.java
- Student Hub trên AWS
- template.yml
- Address
- Ebs
- Outputs
- Structured Backend APIs (`api_v2.py` + `app.py`)
- SecretName
- Zone
- main.js
- sw.js
- get_collection
- student_directory.py
- AlarmEmail
- BorderGroup
- DataVolumeGb
- Domain
- Parameters
- InstanceType
- RepoRef
- RepoUrl
- Deploy on one free-tier EC2 instance
- UED Calculate — Smart Student Academic Companion
- System & Data Architecture
- Deep Focus 40-20, Focus Lock & UED Campus Map
- MongoDB Atlas (PyMongo) Migration
- ued_reference.py
- .getDataset
- .parse
- Đóng gói app Android
- browser_app_shell.js
- Flashcards, Global Quick Search & Roadmap Registration
- rs
- browser_hub.js
- browser_plan.js
- semester_options
- log_in_limits
- test_scan_quality.py
- install.sh
- ref_node_fs
- MongoMigrationTests
- backup.sh
- browser_scan.js
- extract_ke_hoach.py
- updateElements
- knowledge.js
- test_lookup.py
- _timetable_columns
- Cs
- Os
- os
- Ls
- TargetTests
- OCR Benchmark & Student Feature Expansion

## God Nodes (most connected - your core abstractions)
1. `esc()` - 145 edges
2. `icon()` - 100 edges
3. `toast()` - 94 edges
4. `renderIcons()` - 81 edges
5. `putItem()` - 77 edges
6. `Js` - 72 edges
7. `getAll()` - 72 edges
8. `An` - 63 edges
9. `_col()` - 58 edges
10. `Ns` - 58 edges

## Surprising Connections (you probably didn't know these)
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `Core God Nodes (Graphify AST)` --references--> `_run_ocr_file()`  [INFERRED]
  docs/obsidian/01-Repository-Audit-and-Feature-Mapping.md → app.py
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py
- `Core God Nodes (Graphify AST)` --references--> `summarize()`  [INFERRED]
  docs/obsidian/01-Repository-Audit-and-Feature-Mapping.md → regulations.py

## Import Cycles
- None detected.

## Communities (178 total, 39 thin omitted)

### Community 0 - "hub.py"
Cohesion: 0.09
Nodes (36): ask(), current(), _certifier(), _body(), _digest(), _hub_error(), _load(), _private() (+28 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.02
Nodes (101): addElements(), ai(), an(), ao(), at(), beforeDatasetDraw(), beforeDatasetsDraw(), beforeDraw() (+93 more)

### Community 2 - "cv2"
Cohesion: 0.05
Nodes (59): _blue(), _contrast(), _crop_content(), _deskew(), _downscale(), _even_light(), _find_quad(), _fit_area() (+51 more)

### Community 3 - "engines.py"
Cohesion: 0.10
Nodes (22): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _google_is_available(), google_words(), handwriting_words(), _hybrid_once() (+14 more)

### Community 4 - "Js"
Cohesion: 0.07
Nodes (6): buildTicks(), d(), init(), Js, po(), Xs()

### Community 5 - "_col"
Cohesion: 0.11
Nodes (30): class_key(), require(), conduct_summary(), sheet_row(), _col(), vn_today(), working_days(), audit_list() (+22 more)

### Community 6 - "esc"
Cohesion: 0.10
Nodes (73): renderAdvisor(), casesTab(), classTab(), conductTab(), home(), noticesTab(), openCaseForm(), openSheet() (+65 more)

### Community 7 - "api_v2.py"
Cohesion: 0.05
Nodes (50): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+42 more)

### Community 8 - "putItem"
Cohesion: 0.11
Nodes (46): RFC-5545, buildIcsText(), downloadBlob(), exportGradesExcel(), exportIcsCalendar(), exportJsonBackup(), icsEscape(), icsStamp() (+38 more)

### Community 9 - "icon"
Cohesion: 0.27
Nodes (29): googleCalendarLink(), deleteItem(), putItem(), uid(), attachCourseAutocomplete(), closeModal(), confirmDialog(), formatCountdown() (+21 more)

### Community 11 - "db.py"
Cohesion: 0.14
Nodes (13): health(), personal_backup(), clear_lookup_cache(), connect_mongo(), db_status(), get_db_name(), get_mongo_db(), get_mongo_uri() (+5 more)

### Community 12 - "app.py"
Cohesion: 0.06
Nodes (41): api_academics(), api_components(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup(), api_match(), api_ocr_auto() (+33 more)

### Community 13 - "va"
Cohesion: 0.08
Nodes (13): _a(), configure(), f(), generateLabels(), Jn(), ki(), Oi(), Si() (+5 more)

### Community 14 - "grade-forms.js"
Cohesion: 0.14
Nodes (34): courseKey(), ruleForCohort(), termOrder(), blank(), checkGrades(), combineParts(), groups(), lettersFor() (+26 more)

### Community 16 - "Zt"
Cohesion: 0.09
Nodes (15): Bt(), Ft(), Gt(), It(), jt(), kt(), mt(), qt() (+7 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.15
Nodes (10): assert, { chromium }, errors, FIRST, fs, LAST, noSideScroll(), PHONE (+2 more)

### Community 18 - "json"
Cohesion: 0.15
Nodes (3): CalcParityTests, _run_js_calc(), _to_py_courses()

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "a"
Cohesion: 0.08
Nodes (13): a(), aa(), Ae(), afterDatasetsUpdate(), determineDataLimits(), Di(), getValueForPixel(), j() (+5 more)

### Community 21 - "re"
Cohesion: 0.09
Nodes (37): _code(), _hoc_ky_header(), parse_plan(), _semester_number(), attach_catalog(), _blob(), _code(), _day() (+29 more)

### Community 22 - "_run_ocr_file"
Cohesion: 0.11
Nodes (15): annotate_transcript_rows(), _avg_conf(), detect_screenshot_type(), _extract_classification(), _fold_keep_punct(), _num_from(), parse_component_scores(), grab() (+7 more)

### Community 23 - "timetable.js"
Cohesion: 0.18
Nodes (39): currentWeekNumber(), detectConflicts(), detectExamConflictsWithTimetable(), shortDayLabel(), toMinutes(), vnDayFromDate(), weekdayLabel(), addDays() (+31 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "n"
Cohesion: 0.07
Nodes (29): b(), bn, dn(), Do(), e(), ei(), g(), gi() (+21 more)

### Community 26 - "summarize"
Cohesion: 0.20
Nodes (19): _attempt_sort(), _bands(), _course_key(), _d(), _downgrade(), hang_tot_nghiep(), hoc_luc(), _merge_summer_warnings() (+11 more)

### Community 27 - "An"
Cohesion: 0.06
Nodes (8): An, bt, ke(), Mn(), Tn(), u(), vn(), wn()

### Community 28 - "no"
Cohesion: 0.08
Nodes (12): buildLookupTable(), eo(), Fo(), getCenterPoint(), _getTimestampsForTable(), Hs, initOffsets(), no (+4 more)

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.13
Nodes (16): _assign(), _best_under_cap(), _ck_for(), component_score(), cpa(), _d(), _downgrade(), _gpa_value() (+8 more)

### Community 31 - "study-hub.js"
Cohesion: 0.19
Nodes (27): setFocusLock(), acquireWakeLock(), addDaysIso(), AMBIENT_MODES, computeFocusScore(), computeStreak(), currentPhaseTotalMin(), formatClock() (+19 more)

### Community 32 - "advising.py"
Cohesion: 0.14
Nodes (14): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+6 more)

### Community 34 - "calendar_feed.py"
Cohesion: 0.11
Nodes (21): calendar_ics(), google_calendar_callback(), google_calendar_start(), google_calendar_status(), google_calendar_sync(), auth_url(), build_ics(), _clock() (+13 more)

### Community 35 - "_run_ocr_file"
Cohesion: 0.11
Nodes (21): extract_term(), _fold_line(), _grades_from_tail(), parse_computer(), parse_handwriting(), quy_doi_chuan(), reconstruct_lines(), reconstruct_lines_anchor() (+13 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.12
Nodes (14): api_news(), build_board(), categorize(), _clean(), extract_dates(), _fetch_wp(), _fold(), get_board() (+6 more)

### Community 37 - "_LocalMongoCollection"
Cohesion: 0.12
Nodes (5): _apply_projection(), _LocalCursor, _LocalMongoCollection, _LocalMongoDatabase, _match_filter()

### Community 38 - "options"
Cohesion: 0.10
Nodes (25): command, image, logging, restart, driver, options, logging, name (+17 more)

### Community 39 - "export_xlsx.py"
Cohesion: 0.07
Nodes (11): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), EnhancedScheduleOcrTests, XlsxTests (+3 more)

### Community 40 - "renderCreditPlanner"
Cohesion: 0.18
Nodes (26): getCurrentSemester(), creditLimits(), loadLevel(), matchProgram(), nextTerm(), plain(), termNumber(), yearOf() (+18 more)

### Community 41 - "OcrQueue"
Cohesion: 0.12
Nodes (6): _load_recent(), _mean(), OcrQueue, _save_recent(), _trim_memory(), QueueTests

### Community 42 - "environment"
Cohesion: 0.20
Nodes (30): environment, environment, image, profiles, ANTHROPIC_API_KEY, DB_PREPARED, HUB_ADMIN_LOGIN, HUB_ADMIN_PASSWORD (+22 more)

### Community 43 - "hub.js"
Cohesion: 0.07
Nodes (26): blocked, CAPS, FILES, opens, options, reads, RUN, scores (+18 more)

### Community 44 - "advise.js"
Cohesion: 0.19
Nodes (19): addDeadline(), b64url(), b64urlDecode(), checkReminders(), decodeShare(), enableReminders(), encodeShare(), esc() (+11 more)

### Community 45 - "renderOcrCenter"
Cohesion: 0.13
Nodes (32): PERIODS, mountImageEditor(), draw(), getTransformedCanvas(), SEND_SIDE, shrinkForUpload(), toast(), EXTRA (+24 more)

### Community 46 - "package.json"
Cohesion: 0.11
Nodes (20): dependencies, @capacitor/android@^9.0.0, @capacitor/core@^9.0.0, @capacitor/local-notifications@^9.0.0, description, devDependencies, @capacitor/cli@^9.0.0, engines (+12 more)

### Community 47 - "tn"
Cohesion: 0.10
Nodes (5): ce(), de, he(), Qs, tn

### Community 48 - "Properties"
Cohesion: 0.11
Nodes (20): DeletionPolicy, Properties, Type, UpdateReplacePolicy, AvailabilityZone, CidrBlock, EnableDnsHostnames, Encrypted (+12 more)

### Community 49 - "Resources"
Cohesion: 0.11
Nodes (18): Properties, Type, Type, Properties, Type, AllocationId, InstanceId, Roles (+10 more)

### Community 50 - "Statement"
Cohesion: 0.12
Nodes (18): Statement, Version, Properties, Type, PolicyDocument, PolicyName, Statement, Version (+10 more)

### Community 51 - "routes.py"
Cohesion: 0.15
Nodes (8): atlas_unavailable(), _dispatch_sync_ocr(), health(), ocr_job_status(), ocr_job_submit(), prepare_ocr(), scan_detail_score(), send_image()

### Community 52 - "Nguồn quy chế UED/ĐHĐN, năm học 2025–2026"
Cohesion: 0.11
Nodes (18): 1. Thang điểm 10 → chữ → thang 4, 2. Điểm trung bình học kỳ, năm học, tích lũy, 3. Xếp loại học lực, 4. Xếp loại tốt nghiệp và hạ một bậc, 5. Cảnh báo học tập và buộc thôi học, 6. Học lại và học cải thiện, 7. Trọng số điểm thành phần, năm học 2025–2026, 8. Điểm rèn luyện (+10 more)

### Community 53 - ".ok"
Cohesion: 0.16
Nodes (8): student(), Base, CaseTests, ConductTests, DataTests, DirectoryTests, TicketTests, vn()

### Community 55 - "Properties"
Cohesion: 0.12
Nodes (17): Properties, Type, ResourceLocations, ResourceTypes, Schedules, TargetTags, Description, ExecutionRoleArn (+9 more)

### Community 57 - "cpa_outlook"
Cohesion: 0.13
Nodes (10): Core God Nodes (Graphify AST), Feature Mapping Table, Repository Audit & Feature Mapping, cpa_outlook(), consider(), walk(), _credits_afford(), _credits_until() (+2 more)

### Community 58 - "crop.js"
Cohesion: 0.35
Nodes (16): bindOnce(), clamp(), close(), exportJpeg(), fitScale(), onDown(), onMove(), onUp() (+8 more)

### Community 59 - "rs"
Cohesion: 0.13
Nodes (13): be(), ct(), _e(), ge(), gs(), ms(), pe(), ps() (+5 more)

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "rapid_words"
Cohesion: 0.10
Nodes (12): _get_rapid(), rapid_words(), _release_ocr_memory(), _load_font(), OcrQaSuiteTests, draw_exam(), draw_timetable(), ExamParseTests (+4 more)

### Community 63 - "assistant-brain.js"
Cohesion: 0.11
Nodes (33): allCourses(), ask(), classLine(), COMMON, dayIn(), daysTo(), detect(), examLine() (+25 more)

### Community 64 - "portfolio.js"
Cohesion: 0.10
Nodes (51): context, GROUPS, load(), renderAssistant(), answer(), askAi(), drawTickets(), fromHit() (+43 more)

### Community 65 - "hub_auth.py"
Cohesion: 0.18
Nodes (16): accounts_create(), accounts_list(), accounts_update(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password() (+8 more)

### Community 66 - "mongo"
Cohesion: 0.15
Nodes (13): ulimits, MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart (+5 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "run.py"
Cohesion: 0.15
Nodes (5): main(), scan(), score(), PlannerAndThemesTests, test_every_cell_is_read()

### Community 69 - "calc-engine.js"
Cohesion: 0.17
Nodes (21): BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), downgradeRank(), formatVnNumber(), graduationRank() (+13 more)

### Community 70 - "round1"
Cohesion: 0.16
Nodes (10): api_drl(), _classify_drl(), component_result(), drl_result(), letter_from_score10(), round1(), letter_of(), ComponentTests (+2 more)

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "transcript-import.js"
Cohesion: 0.20
Nodes (20): letterFromScore10(), pointsFromLetter(), resolvePoints(), roundHalfUp1(), COLUMNS, findHeader(), NAMES, norm() (+12 more)

### Community 74 - "test_hub_risk.py"
Cohesion: 0.14
Nodes (8): assess(), course(), ParityTests, RiskTests, SwitchTests, GradeInsightTests, grades(), named()

### Community 75 - "ocr"
Cohesion: 0.17
Nodes (13): depends_on, prepare, redis, command, cpu_shares, cpus, depends_on, image (+5 more)

### Community 76 - "steps"
Cohesion: 0.23
Nodes (12): steps, OCR_LIGHT, UED_ORIGIN, VERSION_CODE, steps, env, if, name (+4 more)

### Community 77 - "UED Student Hub"
Cohesion: 0.17
Nodes (11): Ba vai trò, Bảo mật & Quyền riêng tư, Chạy nhanh trên máy local, Còn phải chốt với Trường, Cấu trúc dự án, Dữ liệu nằm ở đâu, Kiểm thử tự động, Năm mô-đun (+3 more)

### Community 78 - "services"
Cohesion: 0.17
Nodes (11): key, value, services, buildCommand, envVars, healthCheckPath, name, plan (+3 more)

### Community 79 - "HubError"
Cohesion: 0.22
Nodes (14): _ai_system(), _ask_ai(), _classes(), create_account(), _unit(), HubError, _case_for(), cases_update() (+6 more)

### Community 80 - "js"
Cohesion: 0.17
Nodes (5): js(), AssistantBrainTests, chat(), KnowledgeTests, TranscriptImportTests

### Community 81 - "Eo"
Cohesion: 0.13
Nodes (5): Bi(), Ci(), Eo, Fi(), zi()

### Community 82 - "ci.yml"
Cohesion: 0.22
Nodes (6): concurrency, cancel-in-progress, group, name, permissions, contents

### Community 83 - "Properties"
Cohesion: 0.18
Nodes (11): DependsOn, Properties, Type, DestinationCidrBlock, GatewayId, RouteTableId, SubnetId, DefaultRoute (+3 more)

### Community 85 - "academics-ui.js"
Cohesion: 0.38
Nodes (10): escape(), fmt(), loadNews(), partEditor(), payload(), refreshAcademics(), renderNews(), renderSummary() (+2 more)

### Community 87 - "hub_conduct.py"
Cohesion: 0.26
Nodes (11): audit(), _approve(), conduct_approve_many(), conduct_decide(), conduct_open(), read_discipline(), read_scores(), _sheet_for() (+3 more)

### Community 88 - "proxy"
Cohesion: 0.20
Nodes (10): condition, app, HUB_DOMAIN, depends_on, environment, ports, restart, ulimits (+2 more)

### Community 89 - "SecurityGroupIngress"
Cohesion: 0.20
Nodes (10): GroupDescription, SecurityGroupIngress, WebAccess, CidrIp, Description, FromPort, IpProtocol, ToPort (+2 more)

### Community 90 - "grade-ocr"
Cohesion: 0.20
Nodes (9): build, container_name, environment, image, ports, restart, volumes, services (+1 more)

### Community 91 - "jobs"
Cohesion: 0.20
Nodes (10): runs-on, timeout-minutes, jobs, apk, server, test, runs-on, timeout-minutes (+2 more)

### Community 92 - "theme.js"
Cohesion: 0.22
Nodes (13): 1. Credit Planner & Course Recommender (`POST /api/academic/planner/recommend`), 2. Theme & 6 Color Palettes (`static/app/theme.js`), Smart Credit Planner, Course Recommender & Theme System, applyTheme(), bindThemeControls(), clampByte(), deriveCustomPalette(), getPalette() (+5 more)

### Community 93 - "test_student_plan.py"
Cohesion: 0.17
Nodes (5): agenda(), AgendaTests, js(), lesson(), StudyPathTests

### Community 94 - "s"
Cohesion: 0.09
Nodes (14): bo, Bo(), De(), et(), H(), ii(), js(), label() (+6 more)

### Community 95 - "LocalOCR.py"
Cohesion: 0.19
Nodes (13): auto_correct_universal(), get_db_connection(), home(), no_accent_vietnamese(), parse_computer(), parse_handwriting(), perform_cloud_ocr_handwriting(), perform_local_ocr_computer() (+5 more)

### Community 96 - "renderSimulator"
Cohesion: 0.32
Nodes (16): improveOptions(), markOf(), officialList(), planForTarget(), ruleOf(), whatIf(), withRetakes(), dec() (+8 more)

### Community 97 - "on"
Cohesion: 0.22
Nodes (9): origin, on, pull_request, push, workflow_dispatch, description, required, branches (+1 more)

### Community 98 - "with"
Cohesion: 0.22
Nodes (9): with, cache, distribution, java-version, name, node-version, path, python-version (+1 more)

### Community 100 - "healthcheck"
Cohesion: 0.50
Nodes (8): healthcheck, interval, retries, start_period, test, timeout, healthcheck, healthcheck

### Community 101 - "VpcId"
Cohesion: 0.25
Nodes (8): Properties, Type, InternetGatewayId, VpcId, GatewayAttachment, Routes, Properties, Type

### Community 102 - "risk-engine.js"
Cohesion: 0.16
Nodes (20): Local-First IndexedDB Schema (`ued_calculate_db`, v1), assessRisk(), courseId(), CUM_WARN, dismissalCheck(), fmt(), gpaToStaySafe(), graduationChecklist() (+12 more)

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - "browser_workflow.js"
Cohesion: 0.15
Nodes (9): enter(), signIn(), assert, { chromium }, enter(), errors, fs, PHONE (+1 more)

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 110 - "db.py"
Cohesion: 0.09
Nodes (20): _build_course_index(), by_code(), _catalog(), clean_course_name(), _codes(), course_index(), _grouped_courses(), list_programs() (+12 more)

### Community 112 - "app.py"
Cohesion: 0.29
Nodes (6): excludeFiles, maxDuration, memory, framework, functions, app.py

### Community 114 - "Student Hub trên AWS"
Cohesion: 0.14
Nodes (12): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Nối API mã sinh viên, Student Hub trên AWS, Sức chịu tải, Chạy Student Hub trên máy rẻ, Chọn MongoDB (+4 more)

### Community 115 - "template.yml"
Cohesion: 0.33
Nodes (5): AWSTemplateFormatVersion, Conditions, HasAlarm, InLocalZone, Description

### Community 116 - "Address"
Cohesion: 0.33
Nodes (6): DependsOn, Properties, Type, Domain, NetworkBorderGroup, Address

### Community 117 - "Ebs"
Cohesion: 0.33
Nodes (6): DeviceName, Ebs, Encrypted, VolumeSize, VolumeType, BlockDeviceMappings

### Community 118 - "Outputs"
Cohesion: 0.33
Nodes (6): Description, Value, Value, Outputs, ElasticIP, InstanceId

### Community 119 - "Structured Backend APIs (`api_v2.py` + `app.py`)"
Cohesion: 0.33
Nodes (6): Academic APIs, API Contracts & Technical Risks, OCR APIs (shared queue + rate limit), Schedule, Exam, Reminder & Export APIs, Structured Backend APIs (`api_v2.py` + `app.py`), Technical Risks & Mitigations

### Community 120 - "SecretName"
Cohesion: 0.40
Nodes (5): SecretName, AllowedPattern, Default, Description, Type

### Community 121 - "Zone"
Cohesion: 0.40
Nodes (5): Zone, AllowedPattern, Default, Description, Type

### Community 122 - "main.js"
Cohesion: 0.15
Nodes (33): accountPage(), changePassword(), logout(), renderLogin(), ROLES, applyRole(), getSession(), homeOf() (+25 more)

### Community 123 - "sw.js"
Cohesion: 0.40
Nodes (3): firedKeys, PRECACHE, reminderItems

### Community 124 - "get_collection"
Cohesion: 0.24
Nodes (11): calendar_feed_create(), calendar_feed_revoke(), ensure_tables(), google_session(), load_feed(), revoke_feed(), save_feed(), save_google() (+3 more)

### Community 125 - "student_directory.py"
Cohesion: 0.18
Nodes (6): DirectoryDown, enabled(), _fetch(), lookup(), _NoRedirect, _pick()

### Community 126 - "AlarmEmail"
Cohesion: 0.50
Nodes (4): Default, Description, Type, AlarmEmail

### Community 127 - "BorderGroup"
Cohesion: 0.50
Nodes (4): Default, Description, Type, BorderGroup

### Community 128 - "DataVolumeGb"
Cohesion: 0.50
Nodes (4): Default, MinValue, Type, DataVolumeGb

### Community 129 - "Domain"
Cohesion: 0.50
Nodes (4): AllowedPattern, Description, Type, Domain

### Community 130 - "Parameters"
Cohesion: 0.50
Nodes (4): Default, Type, Parameters, Image

### Community 131 - "InstanceType"
Cohesion: 0.50
Nodes (4): Default, Description, Type, InstanceType

### Community 132 - "RepoRef"
Cohesion: 0.50
Nodes (4): RepoRef, AllowedPattern, Default, Type

### Community 133 - "RepoUrl"
Cohesion: 0.50
Nodes (4): RepoUrl, AllowedPattern, Default, Type

### Community 134 - "Deploy on one free-tier EC2 instance"
Cohesion: 0.50
Nodes (3): CloudShell, Deploy on one free-tier EC2 instance, Google Calendar OAuth

### Community 135 - "UED Calculate — Smart Student Academic Companion"
Cohesion: 0.50
Nodes (4): Core Design Principles, Implementation Roadmap Status, UED Calculate — Smart Student Academic Companion, Vault Navigation

### Community 136 - "System & Data Architecture"
Cohesion: 0.67
Nodes (3): Grade Calculation Rules, High-Level Architecture, System & Data Architecture

### Community 137 - "Deep Focus 40-20, Focus Lock & UED Campus Map"
Cohesion: 0.50
Nodes (4): 1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`), 2. Focus Lock & Pre-Class Room Alert Pipeline, 3. Deep Focus Study Hub Upgrades (`static/app/views/study-hub.js`), Deep Focus 40-20, Focus Lock & UED Campus Map

### Community 138 - "MongoDB Atlas (PyMongo) Migration"
Cohesion: 0.50
Nodes (4): Collections & Indexes, Environment Variables, MongoDB Atlas (PyMongo) Migration, Seeding Atlas

### Community 143 - "Đóng gói app Android"
Cohesion: 0.67
Nodes (3): Dựng APK, Phần mã của máy, Đóng gói app Android

### Community 144 - "browser_app_shell.js"
Cohesion: 0.22
Nodes (7): assert, { chromium }, fs, http, ORIGIN, path, TYPES

### Community 157 - "browser_hub.js"
Cohesion: 0.15
Nodes (8): assert, { chromium }, errors, fs, activate(), api, call(), crypto

### Community 158 - "browser_plan.js"
Cohesion: 0.15
Nodes (10): assert, { chromium }, errors, fs, SCALE, assert, { chromium }, errors (+2 more)

### Community 159 - "semester_options"
Cohesion: 0.25
Nodes (5): api_semester_options(), _plan_from_choice(), semester_options(), walk(), SemesterOptionTests

### Community 161 - "test_scan_quality.py"
Cohesion: 0.13
Nodes (8): test_huge_png_is_refused(), test_misread_code_is_fixed_only_when_name_agrees(), test_missing_credit_is_not_taken_from_the_mark(), test_server_error_text_is_not_leaked(), clean_name(), main(), parse_page(), strip()

### Community 162 - "install.sh"
Cohesion: 0.83
Nodes (3): main(), install.sh script, up()

### Community 166 - "browser_scan.js"
Cohesion: 0.18
Nodes (6): assert, { chromium }, fs, path, truth, { chromium }

### Community 167 - "extract_ke_hoach.py"
Cohesion: 0.18
Nodes (6): CampusAndFocusTests, _catalog(), main(), _ocr_pdf(), _urls(), _words()

### Community 168 - "updateElements"
Cohesion: 0.39
Nodes (3): Bn(), _calculateBarValuePixels(), updateElements()

### Community 169 - "knowledge.js"
Cohesion: 0.33
Nodes (5): CRISIS, grams(), STOP, STOP_VN, SYN

### Community 173 - "_timetable_columns"
Cohesion: 0.33
Nodes (4): _separators(), _timetable_columns(), fit(), peak()

### Community 177 - "os"
Cohesion: 0.08
Nodes (5): client_key(), _device(), sign_in(), LimitTests, FakeApi

### Community 181 - "OCR Benchmark & Student Feature Expansion"
Cohesion: 0.67
Nodes (3): OCR Benchmark & Student Feature Expansion, Real-Image OCR Benchmark (Before vs After), Single-Pass `/api/ocr/auto` Flow

## Knowledge Gaps
- **1 isolated node(s):** `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 922 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IndexedDB v2 New Object Stores` connect `_run_ocr_file` to `grade-forms.js`, `OCR Benchmark & Student Feature Expansion`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **What connects `RFC-5545` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hub.py` be split into smaller, more focused modules?**
  _Cohesion score 0.08897243107769423 - nodes in this community are weakly interconnected._
- **Why does `courseKey()` connect `grade-forms.js` to `_run_ocr_file`, `assistant-brain.js`, `calc-engine.js`, `transcript-import.js`, `renderSimulator`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.024340044742729307 - nodes in this community are weakly interconnected._
- **Why does `Quyết định cần nhớ` connect `api_v2.py` to `_col`, `timetable.js`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `cv2` be split into smaller, more focused modules?**
  _Cohesion score 0.05009276437847866 - nodes in this community are weakly interconnected._