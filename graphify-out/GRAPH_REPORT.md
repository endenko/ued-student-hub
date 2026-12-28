# Graph Report - ued-student-hub  (2026-12-28)

## Corpus Check
- 169 files · ~247,081 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 35 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 3)

## Summary
- 3076 nodes · 7951 edges · 156 communities (118 shown, 38 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 215 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `798d4db0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- hub.py
- chart.umd.min.js
- LocalOCR.py
- engines.py
- Js
- conduct.js
- esc
- api_v2.py
- main.js
- toast
- Ns
- db.py
- app.py
- va
- calc-engine.js
- s
- Zt
- browser_roles.js
- os
- boards.js
- a
- re
- _run_ocr_file
- timetable.js
- studio.js
- n
- regulations.py
- An
- no
- script.js
- solver.py
- study-hub.js
- advising.py
- NativeBridge.java
- json
- auto_correct_universal
- newsfeed.py
- _LocalMongoCollection
- options
- export_xlsx.py
- Eo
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
- bn
- test_hub_roles.py
- Properties
- summarize
- cpa_outlook
- crop.js
- ws
- jn
- Properties
- ho
- HubTests
- ocr_queue.py
- .notifyPlugins
- mongo
- Properties
- parse_plan
- RealOcrSamplesTests
- ued_reference.py
- prepare
- user-data.sh
- solve
- assess
- ocr
- steps
- UED Student Hub
- services
- u
- bt
- rs
- ci.yml
- Properties
- academics-ui.js
- En
- test_mongodb_migration.py
- proxy
- SecurityGroupIngress
- grade-ocr
- jobs
- theme.js
- .buildOrUpdateControllers
- sn
- reconstruct_lines
- build_ued_courses.py
- on
- with
- ApiV2Tests
- healthcheck
- VpcId
- schedule-ui.js
- _this
- test_calc_parity.py
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- table-file.js
- Cs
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
- Student Hub: ba vai trò và máy chủ
- sw.js
- Os
- PlannerAndThemesTests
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
- test_calendar_feed.py
- CampusAndFocusTests
- _ocr_switch
- Đóng gói app Android
- Smart Credit Planner, Course Recommender & Theme System
- Flashcards, Global Quick Search & Roadmap Registration

## God Nodes (most connected - your core abstractions)
1. `esc()` - 125 edges
2. `toast()` - 89 edges
3. `icon()` - 87 edges
4. `renderIcons()` - 77 edges
5. `putItem()` - 75 edges
6. `Js` - 72 edges
7. `getAll()` - 70 edges
8. `An` - 63 edges
9. `Ns` - 58 edges
10. `_col()` - 46 edges

## Surprising Connections (you probably didn't know these)
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py
- `Visual Polish Fixes Applied After Screenshot Review` --references--> `nearestLetter()`  [INFERRED]
  docs/obsidian/04-Test-Report-and-Deployment.md → static/app/calc-engine.js
- `2. Theme & 6 Color Palettes (`static/app/theme.js`)` --references--> `deriveCustomPalette()`  [INFERRED]
  docs/obsidian/09-Credit-Planner-and-Theme-System.md → static/app/theme.js
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js

## Import Cycles
- None detected.

## Communities (156 total, 38 thin omitted)

### Community 0 - "hub.py"
Cohesion: 0.05
Nodes (88): _ai_system(), ask(), _ask_ai(), accounts_create(), accounts_list(), accounts_update(), audit(), auth_login() (+80 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.03
Nodes (75): addElements(), ai(), an(), ao(), at(), be(), beforeDatasetDraw(), beforeDatasetsDraw() (+67 more)

### Community 2 - "LocalOCR.py"
Cohesion: 0.05
Nodes (55): auto_correct_universal(), get_db_connection(), home(), no_accent_vietnamese(), parse_computer(), parse_handwriting(), perform_cloud_ocr_handwriting(), perform_local_ocr_computer() (+47 more)

### Community 3 - "engines.py"
Cohesion: 0.06
Nodes (34): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _get_rapid(), _google_is_available(), google_words(), handwriting_words() (+26 more)

### Community 4 - "Js"
Cohesion: 0.06
Nodes (6): d(), Ie(), js(), Js, Xs(), ze()

### Community 5 - "conduct.js"
Cohesion: 0.08
Nodes (57): chat, renderAssistant(), answer(), askAi(), fromHit(), ROUTE, START, classList() (+49 more)

### Community 6 - "esc"
Cohesion: 0.12
Nodes (58): renderAdvisor(), casesTab(), classTab(), conductTab(), home(), noticesTab(), openCaseForm(), row() (+50 more)

### Community 7 - "api_v2.py"
Cohesion: 0.06
Nodes (41): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+33 more)

### Community 8 - "main.js"
Cohesion: 0.10
Nodes (56): RFC-5545, buildIcsText(), downloadBlob(), exportGradesExcel(), exportIcsCalendar(), exportJsonBackup(), googleCalendarLink(), icsEscape() (+48 more)

### Community 9 - "toast"
Cohesion: 0.17
Nodes (53): detectExamConflictsWithTimetable(), deleteItem(), ensureSemesterExists(), getCurrentSemester(), putItem(), uid(), ticketForm(), attachCourseAutocomplete() (+45 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (8): As(), initialize(), Ls(), Ns, g(), Rs(), rt(), zs()

### Community 11 - "db.py"
Cohesion: 0.07
Nodes (35): personal_backup(), all_subjects(), _build_course_index(), by_code(), _catalog(), clean_course_name(), clear_lookup_cache(), connect_mongo() (+27 more)

### Community 12 - "app.py"
Cohesion: 0.07
Nodes (45): api_academics(), api_advise(), api_components(), api_drl(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup() (+37 more)

### Community 13 - "va"
Cohesion: 0.08
Nodes (14): _a(), configure(), Ee(), f(), generateLabels(), ki(), Le(), Oi() (+6 more)

### Community 14 - "calc-engine.js"
Cohesion: 0.10
Nodes (46): BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), courseKey(), downgradeRank(), formatVnNumber() (+38 more)

### Community 15 - "s"
Cohesion: 0.07
Nodes (31): Bn(), bo, _calculateBarIndexPixels(), _calculateBarValuePixels(), De(), Fn(), getLabelAndValue(), getMaxOverflow() (+23 more)

### Community 16 - "Zt"
Cohesion: 0.06
Nodes (19): Bt(), ce(), de, Ft(), Gt(), he(), It(), jt() (+11 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.05
Nodes (29): html, origin, assert, { chromium }, fs, http, ORIGIN, path (+21 more)

### Community 18 - "os"
Cohesion: 0.09
Nodes (9): js(), SwitchTests, TargetTests, _rss_kb(), _catalog(), main(), _ocr_pdf(), _urls() (+1 more)

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "a"
Cohesion: 0.07
Nodes (17): a(), aa(), afterDatasetsUpdate(), determineDataLimits(), Di(), getValueForPixel(), _i(), j() (+9 more)

### Community 21 - "re"
Cohesion: 0.14
Nodes (28): attach_catalog(), _blob(), _code(), _day(), _detect_exam_type(), _explode(), _extract_inline_periods_and_weeks(), _header_kind() (+20 more)

### Community 22 - "_run_ocr_file"
Cohesion: 0.09
Nodes (24): _run_ocr_file(), _attach_detection(), _build_schedule_payload(), _build_summary_payload(), _build_transcript_payload(), _engine_name(), term_label(), Core God Nodes (Graphify AST) (+16 more)

### Community 23 - "timetable.js"
Cohesion: 0.15
Nodes (31): currentWeekNumber(), detectConflicts(), shortDayLabel(), toMinutes(), vnDayFromDate(), weekdayLabel(), personal(), initials() (+23 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "n"
Cohesion: 0.09
Nodes (27): Ae(), b(), ca(), Do(), e(), ei(), fs(), g() (+19 more)

### Community 26 - "regulations.py"
Cohesion: 0.11
Nodes (19): _bands(), _classify_drl(), component_result(), _course_key(), _d(), _downgrade(), drl_result(), hang_tot_nghiep() (+11 more)

### Community 28 - "no"
Cohesion: 0.11
Nodes (6): eo(), Fo(), _getTimestampsForTable(), no, nt(), zo()

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.15
Nodes (16): _assign(), _best_under_cap(), _ck_for(), cpa(), _d(), _downgrade(), _gpa_value(), _label() (+8 more)

### Community 31 - "study-hub.js"
Cohesion: 0.19
Nodes (27): setFocusLock(), acquireWakeLock(), addDaysIso(), AMBIENT_MODES, computeFocusScore(), computeStreak(), currentPhaseTotalMin(), formatClock() (+19 more)

### Community 32 - "advising.py"
Cohesion: 0.14
Nodes (13): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+5 more)

### Community 34 - "json"
Cohesion: 0.16
Nodes (20): auth_url(), build_ics(), _clock(), ensure_tables(), ensure_ued_calendar(), exchange_code(), google_session(), _ics_escape() (+12 more)

### Community 35 - "auto_correct_universal"
Cohesion: 0.10
Nodes (17): auto_correct_universal(), _clean_raw_name(), expand_abbr(), extract_term(), _fold_line(), _grades_from_tail(), parse_computer(), parse_handwriting() (+9 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.13
Nodes (13): build_board(), categorize(), _clean(), extract_dates(), _fetch_wp(), _fold(), get_board(), _load() (+5 more)

### Community 37 - "_LocalMongoCollection"
Cohesion: 0.12
Nodes (5): _apply_projection(), _LocalCursor, _LocalMongoCollection, _LocalMongoDatabase, _match_filter()

### Community 38 - "options"
Cohesion: 0.10
Nodes (24): command, image, logging, restart, driver, options, logging, name (+16 more)

### Community 39 - "export_xlsx.py"
Cohesion: 0.12
Nodes (8): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), XlsxTests, StudioRouteTests

### Community 40 - "Eo"
Cohesion: 0.13
Nodes (5): Bi(), Ci(), Eo, Fi(), zi()

### Community 41 - "OcrQueue"
Cohesion: 0.17
Nodes (3): _load_recent(), OcrQueue, QueueTests

### Community 42 - "environment"
Cohesion: 0.29
Nodes (22): environment, ANTHROPIC_API_KEY, DB_PREPARED, HUB_ADMIN_LOGIN, HUB_ADMIN_PASSWORD, HUB_AI_DAILY, HUB_REQUIRE_DB, HUB_RETENTION_DAYS (+14 more)

### Community 43 - "hub.js"
Cohesion: 0.10
Nodes (18): blocked, CAPS, FILES, opens, options, reads, RUN, scores (+10 more)

### Community 44 - "advise.js"
Cohesion: 0.19
Nodes (19): addDeadline(), b64url(), b64urlDecode(), checkReminders(), decodeShare(), enableReminders(), encodeShare(), esc() (+11 more)

### Community 45 - "renderOcrCenter"
Cohesion: 0.20
Nodes (21): mountImageEditor(), draw(), getTransformedCanvas(), lessonKey(), modeMetaById(), renderOcrCenter(), activeEffectiveMode(), addLookup() (+13 more)

### Community 46 - "package.json"
Cohesion: 0.11
Nodes (20): dependencies, @capacitor/android@^9.0.0, @capacitor/core@^9.0.0, @capacitor/local-notifications@^9.0.0, description, devDependencies, @capacitor/cli@^9.0.0, engines (+12 more)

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
Nodes (17): 1. Thang điểm 10 → chữ → thang 4, 2. Điểm trung bình học kỳ, năm học, tích lũy, 3. Xếp loại học lực, 4. Xếp loại tốt nghiệp và hạ một bậc, 5. Cảnh báo học tập và buộc thôi học, 6. Học lại và học cải thiện, 7. Trọng số điểm thành phần, năm học 2025–2026, 8. Điểm rèn luyện (+9 more)

### Community 53 - "bn"
Cohesion: 0.15
Nodes (4): bn, dn(), pn(), un()

### Community 54 - "test_hub_roles.py"
Cohesion: 0.22
Nodes (3): sign_in(), RoleTests, student()

### Community 55 - "Properties"
Cohesion: 0.12
Nodes (17): Properties, Type, ResourceLocations, ResourceTypes, Schedules, TargetTags, Description, ExecutionRoleArn (+9 more)

### Community 56 - "summarize"
Cohesion: 0.26
Nodes (9): _attempt_sort(), _merge_summer_warnings(), _num(), _snapshot(), summarize(), _term_key(), _weighted(), _year_rows() (+1 more)

### Community 57 - "cpa_outlook"
Cohesion: 0.15
Nodes (8): round2(), cpa_outlook(), consider(), walk(), _credits_afford(), _credits_until(), retake_downgrade_note(), OutlookTests

### Community 58 - "crop.js"
Cohesion: 0.35
Nodes (16): bindOnce(), clamp(), close(), exportJpeg(), fitScale(), onDown(), onMove(), onUp() (+8 more)

### Community 59 - "ws"
Cohesion: 0.16
Nodes (10): ct(), ge(), gs(), ms(), ps(), _s(), vs(), we() (+2 more)

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "ho"
Cohesion: 0.16
Nodes (11): ho(), Hs, inRange(), inXRange(), inYRange(), K(), li(), oo() (+3 more)

### Community 64 - "ocr_queue.py"
Cohesion: 0.15
Nodes (3): _mean(), _save_recent(), _trim_memory()

### Community 66 - "mongo"
Cohesion: 0.14
Nodes (14): ulimits, MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart (+6 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "parse_plan"
Cohesion: 0.23
Nodes (6): _code(), _hoc_ky_header(), parse_plan(), _semester_number(), PlanParseTests, word()

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "solve"
Cohesion: 0.23
Nodes (4): component_score(), solve(), ComponentTests, SolveTests

### Community 74 - "assess"
Cohesion: 0.28
Nodes (4): assess(), course(), ParityTests, RiskTests

### Community 75 - "ocr"
Cohesion: 0.18
Nodes (12): depends_on, prepare, redis, command, cpus, depends_on, image, mem_limit (+4 more)

### Community 76 - "steps"
Cohesion: 0.23
Nodes (12): steps, OCR_LIGHT, UED_ORIGIN, VERSION_CODE, steps, env, if, name (+4 more)

### Community 77 - "UED Student Hub"
Cohesion: 0.17
Nodes (11): Ba vai trò, Bảo mật & Quyền riêng tư, Chạy nhanh trên máy local, Còn phải chốt với Trường, Cấu trúc dự án, Dữ liệu nằm ở đâu, Kiểm thử tự động, Năm mô-đun (+3 more)

### Community 78 - "services"
Cohesion: 0.17
Nodes (11): key, value, services, buildCommand, envVars, healthCheckPath, name, plan (+3 more)

### Community 79 - "u"
Cohesion: 0.24
Nodes (4): dt(), u(), vn(), wn()

### Community 82 - "ci.yml"
Cohesion: 0.22
Nodes (6): concurrency, cancel-in-progress, group, name, permissions, contents

### Community 83 - "Properties"
Cohesion: 0.18
Nodes (11): DependsOn, Properties, Type, DestinationCidrBlock, GatewayId, RouteTableId, SubnetId, DefaultRoute (+3 more)

### Community 85 - "academics-ui.js"
Cohesion: 0.38
Nodes (10): escape(), fmt(), loadNews(), partEditor(), payload(), refreshAcademics(), renderNews(), renderSummary() (+2 more)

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
Cohesion: 0.33
Nodes (9): applyTheme(), clampByte(), deriveCustomPalette(), getPalette(), hexToRgb(), resolveThemeMode(), rgbToHex(), THEME_CACHE_KEY (+1 more)

### Community 94 - "sn"
Cohesion: 0.33
Nodes (3): nn(), on(), sn

### Community 95 - "reconstruct_lines"
Cohesion: 0.22
Nodes (5): _phone_row_cut(), reconstruct_lines(), reconstruct_lines_anchor(), reconstruct_lines_phone(), _x_separated()

### Community 96 - "build_ued_courses.py"
Cohesion: 0.36
Nodes (4): clean_name(), main(), parse_page(), strip()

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

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - "test_calc_parity.py"
Cohesion: 0.39
Nodes (3): CalcParityTests, _run_js_calc(), _to_py_courses()

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 109 - "table-file.js"
Cohesion: 0.43
Nodes (6): COLUMNS, NAMES, parseCsv(), parseXlsx(), readTable(), unzip()

### Community 112 - "app.py"
Cohesion: 0.29
Nodes (6): excludeFiles, maxDuration, memory, framework, functions, app.py

### Community 114 - "Student Hub trên AWS"
Cohesion: 0.33
Nodes (5): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Student Hub trên AWS, Sức chịu tải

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

### Community 122 - "Student Hub: ba vai trò và máy chủ"
Cohesion: 0.40
Nodes (4): Bản đồ tệp, Quyết định cần nhớ, Quyền, Student Hub: ba vai trò và máy chủ

### Community 123 - "sw.js"
Cohesion: 0.40
Nodes (3): firedKeys, PRECACHE, reminderItems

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
Cohesion: 0.50
Nodes (4): Grade Calculation Rules, High-Level Architecture, Local-First IndexedDB Schema (`ued_calculate_db`, v1), System & Data Architecture

### Community 137 - "Deep Focus 40-20, Focus Lock & UED Campus Map"
Cohesion: 0.50
Nodes (4): 1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`), 2. Focus Lock & Pre-Class Room Alert Pipeline, 3. Deep Focus Study Hub Upgrades (`static/app/views/study-hub.js`), Deep Focus 40-20, Focus Lock & UED Campus Map

### Community 138 - "MongoDB Atlas (PyMongo) Migration"
Cohesion: 0.50
Nodes (4): Collections & Indexes, Environment Variables, MongoDB Atlas (PyMongo) Migration, Seeding Atlas

### Community 143 - "Đóng gói app Android"
Cohesion: 0.67
Nodes (3): Dựng APK, Phần mã của máy, Đóng gói app Android

### Community 144 - "Smart Credit Planner, Course Recommender & Theme System"
Cohesion: 0.67
Nodes (3): 1. Credit Planner & Course Recommender (`POST /api/academic/planner/recommend`), 2. Theme & 6 Color Palettes (`static/app/theme.js`), Smart Credit Planner, Course Recommender & Theme System

## Knowledge Gaps
- **1 isolated node(s):** `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 802 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **38 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IndexedDB v2 New Object Stores` connect `auto_correct_universal` to `calc-engine.js`, `_run_ocr_file`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._
- **What connects `RFC-5545` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hub.py` be split into smaller, more focused modules?**
  _Cohesion score 0.050070854983467174 - nodes in this community are weakly interconnected._
- **Why does `courseKey()` connect `calc-engine.js` to `auto_correct_universal`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.026919242273180457 - nodes in this community are weakly interconnected._
- **Why does `_run_ocr_file()` connect `_run_ocr_file` to `LocalOCR.py`, `engines.py`, `app.py`, `os`, `auto_correct_universal`, `reconstruct_lines`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Should `LocalOCR.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05112279025322503 - nodes in this community are weakly interconnected._