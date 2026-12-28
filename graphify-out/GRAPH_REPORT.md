# Graph Report - ued-student-hub  (2026-12-28)

## Corpus Check
- 178 files · ~264,673 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 35 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 3)

## Summary
- 3222 nodes · 8416 edges · 166 communities (132 shown, 34 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 220 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ae8ff815`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- _col
- chart.umd.min.js
- cv2
- engines.py
- Js
- conduct.js
- esc
- api_v2.py
- toast
- icon
- Ns
- db.py
- app.py
- va
- calc-engine.js
- l
- Zt
- browser_roles.js
- os
- boards.js
- a
- re
- _run_ocr_file
- ui.js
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
- calendar_feed.py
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
- HubTests
- Properties
- summarize
- cpa_outlook
- crop.js
- rs
- jn
- Properties
- ho
- assistant-brain.js
- assistant.js
- .update
- mongo
- Properties
- hub_auth.py
- RealOcrSamplesTests
- build.py
- prepare
- user-data.sh
- solve
- test_hub_risk.py
- ocr
- steps
- UED Student Hub
- services
- u
- bt
- test_hub_api.py
- ci.yml
- Properties
- academics-ui.js
- En
- HubError
- proxy
- SecurityGroupIngress
- grade-ocr
- jobs
- theme.js
- .buildOrUpdateControllers
- s
- LocalOCR.py
- hub.py
- on
- with
- ApiV2Tests
- healthcheck
- VpcId
- risk-engine.js
- schedule-ui.js
- _this
- build_guide_figures.py
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- transcript-import.js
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
- build_qlht_assets.py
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
- test_phone_ocr.py
- test_schedule_parse.py
- hub_core.py
- Đóng gói app Android
- browser_app_shell.js
- Flashcards, Global Quick Search & Roadmap Registration
- nofile
- browser_hub.js
- browser_student.js
- services
- browser_roles_lib.js
- pil
- install.sh
- ref_node_fs
- OCR Benchmark & Student Feature Expansion
- backup.sh

## God Nodes (most connected - your core abstractions)
1. `esc()` - 133 edges
2. `icon()` - 92 edges
3. `toast()` - 92 edges
4. `renderIcons()` - 80 edges
5. `putItem()` - 74 edges
6. `getAll()` - 72 edges
7. `Js` - 72 edges
8. `An` - 63 edges
9. `Ns` - 58 edges
10. `openModal()` - 48 edges

## Surprising Connections (you probably didn't know these)
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `Core God Nodes (Graphify AST)` --references--> `_run_ocr_file()`  [INFERRED]
  docs/obsidian/01-Repository-Audit-and-Feature-Mapping.md → app.py
- `Core God Nodes (Graphify AST)` --references--> `prepare_phone_image()`  [INFERRED]
  docs/obsidian/01-Repository-Audit-and-Feature-Mapping.md → ocr/prepare.py

## Import Cycles
- None detected.

## Communities (166 total, 34 thin omitted)

### Community 0 - "_col"
Cohesion: 0.14
Nodes (21): _col(), _load(), _public(), cv_delete(), cv_get(), drl_delete(), drl_get(), audit_list() (+13 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.03
Nodes (81): addElements(), ai(), an(), ao(), at(), be(), beforeDatasetDraw(), beforeDatasetsDraw() (+73 more)

### Community 2 - "cv2"
Cohesion: 0.16
Nodes (14): _contrast(), _crop_content(), _deskew(), _downscale(), _fit_side(), _is_heic(), looks_like_phone_capture(), _open_pil() (+6 more)

### Community 3 - "engines.py"
Cohesion: 0.07
Nodes (27): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _get_rapid(), _google_is_available(), google_words(), handwriting_words() (+19 more)

### Community 4 - "Js"
Cohesion: 0.07
Nodes (5): d(), Ie(), Js, Xs(), ze()

### Community 5 - "conduct.js"
Cohesion: 0.13
Nodes (30): classList(), identity, renderConduct(), calculate(), evidence(), reviewBox(), save(), renderConductReview() (+22 more)

### Community 6 - "esc"
Cohesion: 0.12
Nodes (58): renderAdvisor(), casesTab(), classTab(), conductTab(), home(), noticesTab(), openCaseForm(), row() (+50 more)

### Community 7 - "api_v2.py"
Cohesion: 0.07
Nodes (40): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+32 more)

### Community 8 - "toast"
Cohesion: 0.10
Nodes (71): exportJsonBackup(), importJsonBackup(), restoreLastSnapshot(), bulkPut(), clearAllStores(), clearStore(), defaultWeekStartForSemester(), deleteItem() (+63 more)

### Community 9 - "icon"
Cohesion: 0.16
Nodes (39): exportGradesExcel(), formatVnNumber(), optionsOf(), scholarship(), cohortYear(), mail(), draw(), closeModal() (+31 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (11): As(), Bn(), _calculateBarValuePixels(), initialize(), Ls(), Ns, g(), Rs() (+3 more)

### Community 11 - "db.py"
Cohesion: 0.05
Nodes (35): personal_backup(), all_subjects(), _build_course_index(), by_code(), _catalog(), clean_course_name(), clear_lookup_cache(), connect_mongo() (+27 more)

### Community 12 - "app.py"
Cohesion: 0.05
Nodes (52): api_academics(), api_advise(), api_components(), api_drl(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup() (+44 more)

### Community 13 - "va"
Cohesion: 0.08
Nodes (12): _a(), configure(), Ee(), generateLabels(), ki(), Le(), Oi(), Si() (+4 more)

### Community 14 - "calc-engine.js"
Cohesion: 0.10
Nodes (53): BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), courseKey(), downgradeRank(), graduationRank() (+45 more)

### Community 15 - "l"
Cohesion: 0.12
Nodes (17): _calculateBarIndexPixels(), Fn(), getLabelAndValue(), getMaxOverflow(), _getRuler(), _getStackCount(), _getStackIndex(), _getStacks() (+9 more)

### Community 16 - "Zt"
Cohesion: 0.07
Nodes (14): ce(), de, he(), It(), jt(), kt(), mt(), Qs (+6 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.14
Nodes (12): assert, { chromium }, enter(), errors, FIRST, fs, LAST, signIn() (+4 more)

### Community 18 - "os"
Cohesion: 0.04
Nodes (18): _load_recent(), _mean(), _save_recent(), _trim_memory(), CalcParityTests, _run_js_calc(), _to_py_courses(), CampusAndFocusTests (+10 more)

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "a"
Cohesion: 0.07
Nodes (17): a(), aa(), afterDatasetsUpdate(), determineDataLimits(), Di(), getValueForPixel(), _i(), j() (+9 more)

### Community 21 - "re"
Cohesion: 0.09
Nodes (35): _code(), _hoc_ky_header(), parse_plan(), _semester_number(), attach_catalog(), _blob(), _code(), _day() (+27 more)

### Community 22 - "_run_ocr_file"
Cohesion: 0.08
Nodes (23): extract_term(), _run_ocr_file(), _attach_detection(), _build_schedule_payload(), _build_summary_payload(), _build_transcript_payload(), _engine_name(), term_label() (+15 more)

### Community 23 - "ui.js"
Cohesion: 0.11
Nodes (45): RFC-5545, buildIcsText(), downloadBlob(), exportIcsCalendar(), googleCalendarLink(), icsEscape(), icsStamp(), pad2() (+37 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "n"
Cohesion: 0.10
Nodes (25): Ae(), b(), ca(), Do(), e(), ei(), g(), gi() (+17 more)

### Community 26 - "regulations.py"
Cohesion: 0.11
Nodes (19): _bands(), _classify_drl(), component_result(), _course_key(), _d(), _downgrade(), drl_result(), hang_tot_nghiep() (+11 more)

### Community 28 - "no"
Cohesion: 0.11
Nodes (8): eo(), Fo(), _getTimestampsForTable(), Gn(), no, nt(), so(), zo()

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.15
Nodes (16): _assign(), _best_under_cap(), _ck_for(), cpa(), _d(), _downgrade(), _gpa_value(), _label() (+8 more)

### Community 31 - "study-hub.js"
Cohesion: 0.17
Nodes (28): setFocusLock(), acquireWakeLock(), addDaysIso(), AMBIENT_MODES, computeFocusScore(), computeStreak(), currentPhaseTotalMin(), formatClock() (+20 more)

### Community 32 - "advising.py"
Cohesion: 0.14
Nodes (13): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+5 more)

### Community 34 - "calendar_feed.py"
Cohesion: 0.16
Nodes (21): auth_url(), build_ics(), _clock(), ensure_tables(), ensure_ued_calendar(), exchange_code(), google_session(), _ics_escape() (+13 more)

### Community 35 - "auto_correct_universal"
Cohesion: 0.13
Nodes (12): auto_correct_universal(), _clean_raw_name(), expand_abbr(), _fold_line(), _grades_from_tail(), parse_computer(), parse_handwriting(), quy_doi_chuan() (+4 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.13
Nodes (13): build_board(), categorize(), _clean(), extract_dates(), _fetch_wp(), _fold(), get_board(), _load() (+5 more)

### Community 37 - "_LocalMongoCollection"
Cohesion: 0.12
Nodes (5): _apply_projection(), _LocalCursor, _LocalMongoCollection, _LocalMongoDatabase, _match_filter()

### Community 38 - "options"
Cohesion: 0.14
Nodes (18): command, image, logging, restart, driver, options, logging, logging (+10 more)

### Community 39 - "export_xlsx.py"
Cohesion: 0.12
Nodes (8): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), XlsxTests, StudioRouteTests

### Community 40 - "Eo"
Cohesion: 0.11
Nodes (8): buildTicks(), Eo, getPixelForTick(), getPixelForValue(), go(), init(), parse(), po()

### Community 41 - "OcrQueue"
Cohesion: 0.15
Nodes (5): Core God Nodes (Graphify AST), Feature Mapping Table, Repository Audit & Feature Mapping, OcrQueue, QueueTests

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
Cohesion: 0.19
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
Nodes (18): 1. Thang điểm 10 → chữ → thang 4, 2. Điểm trung bình học kỳ, năm học, tích lũy, 3. Xếp loại học lực, 4. Xếp loại tốt nghiệp và hạ một bậc, 5. Cảnh báo học tập và buộc thôi học, 6. Học lại và học cải thiện, 7. Trọng số điểm thành phần, năm học 2025–2026, 8. Điểm rèn luyện (+10 more)

### Community 53 - "bn"
Cohesion: 0.15
Nodes (4): bn, dn(), pn(), un()

### Community 54 - "HubTests"
Cohesion: 0.12
Nodes (4): HubTests, sign_in(), RoleTests, student()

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

### Community 59 - "rs"
Cohesion: 0.09
Nodes (11): ct(), ge(), gs(), ls, ms(), ps(), rs, _s() (+3 more)

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "ho"
Cohesion: 0.16
Nodes (11): ho(), Hs, inRange(), inXRange(), inYRange(), K(), li(), oo() (+3 more)

### Community 63 - "assistant-brain.js"
Cohesion: 0.10
Nodes (34): allCourses(), ask(), classLine(), COMMON, dayIn(), daysTo(), detect(), examLine() (+26 more)

### Community 64 - "assistant.js"
Cohesion: 0.14
Nodes (31): context, GROUPS, load(), renderAssistant(), answer(), askAi(), fromHit(), run() (+23 more)

### Community 66 - "mongo"
Cohesion: 0.22
Nodes (9): MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart, volumes (+1 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "hub_auth.py"
Cohesion: 0.16
Nodes (17): accounts_create(), accounts_list(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password(), create_account() (+9 more)

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "solve"
Cohesion: 0.23
Nodes (4): component_score(), solve(), ComponentTests, SolveTests

### Community 74 - "test_hub_risk.py"
Cohesion: 0.08
Nodes (14): assess(), course(), js(), ParityTests, RiskTests, SwitchTests, TargetTests, AssistantBrainTests (+6 more)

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

### Community 81 - "test_hub_api.py"
Cohesion: 0.08
Nodes (8): log_in_limits(), init_app(), client_key(), _device(), make_limiter(), per_student(), _wide(), LimitTests

### Community 82 - "ci.yml"
Cohesion: 0.22
Nodes (6): concurrency, cancel-in-progress, group, name, permissions, contents

### Community 83 - "Properties"
Cohesion: 0.18
Nodes (11): DependsOn, Properties, Type, DestinationCidrBlock, GatewayId, RouteTableId, SubnetId, DefaultRoute (+3 more)

### Community 85 - "academics-ui.js"
Cohesion: 0.38
Nodes (10): escape(), fmt(), loadNews(), partEditor(), payload(), refreshAcademics(), renderNews(), renderSummary() (+2 more)

### Community 87 - "HubError"
Cohesion: 0.25
Nodes (23): accounts_update(), audit(), class_key(), _classes(), require(), _unit(), _certifier(), _body() (+15 more)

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
Cohesion: 0.23
Nodes (12): 1. Credit Planner & Course Recommender (`POST /api/academic/planner/recommend`), 2. Theme & 6 Color Palettes (`static/app/theme.js`), Smart Credit Planner, Course Recommender & Theme System, applyTheme(), clampByte(), deriveCustomPalette(), getPalette(), hexToRgb() (+4 more)

### Community 94 - "s"
Cohesion: 0.09
Nodes (15): bo, Bo(), De(), et(), H(), ii(), js(), label() (+7 more)

### Community 95 - "LocalOCR.py"
Cohesion: 0.19
Nodes (13): auto_correct_universal(), get_db_connection(), home(), no_accent_vietnamese(), parse_computer(), parse_handwriting(), perform_cloud_ocr_handwriting(), perform_local_ocr_computer() (+5 more)

### Community 96 - "hub.py"
Cohesion: 0.21
Nodes (15): _ai_system(), ask(), _ask_ai(), _new(), _text(), cv_create(), cv_fingerprint(), cv_verify() (+7 more)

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
Cohesion: 0.22
Nodes (15): assessRisk(), courseId(), CUM_WARN, fmt(), gpaToStaySafe(), graduationForecast(), letterOf(), MAX_CREDITS (+7 more)

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - "build_guide_figures.py"
Cohesion: 0.47
Nodes (11): browser(), crops(), font(), main(), save(), step_computer(), step_login(), step_menu() (+3 more)

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 109 - "transcript-import.js"
Cohesion: 0.22
Nodes (18): COLUMNS, findHeader(), NAMES, norm(), parseCsv(), parseXlsx(), readTable(), toStudents() (+10 more)

### Community 112 - "app.py"
Cohesion: 0.29
Nodes (6): excludeFiles, maxDuration, memory, framework, functions, app.py

### Community 114 - "Student Hub trên AWS"
Cohesion: 0.17
Nodes (10): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Student Hub trên AWS, Sức chịu tải, Chạy Student Hub trên máy rẻ, Chọn MongoDB, Chọn máy (+2 more)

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

### Community 124 - "build_qlht_assets.py"
Cohesion: 0.37
Nodes (11): badge(), crop_mark(), example_card(), font(), formula_card(), highlight_menu(), main(), redact_menu() (+3 more)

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

### Community 140 - "test_phone_ocr.py"
Cohesion: 0.24
Nodes (5): _camera_photo(), _mobile_screenshot(), PhoneOcrTests, _read(), _signature()

### Community 141 - "test_schedule_parse.py"
Cohesion: 0.26
Nodes (7): draw_exam(), draw_timetable(), ExamParseTests, _font(), TimetableImageTests, TimetableParseTests, word()

### Community 142 - "hub_core.py"
Cohesion: 0.18
Nodes (5): _hub_error(), _now(), _private(), storage_ready(), status()

### Community 143 - "Đóng gói app Android"
Cohesion: 0.67
Nodes (3): Dựng APK, Phần mã của máy, Đóng gói app Android

### Community 144 - "browser_app_shell.js"
Cohesion: 0.18
Nodes (7): assert, { chromium }, fs, http, ORIGIN, path, TYPES

### Community 156 - "nofile"
Cohesion: 0.22
Nodes (9): ulimits, ulimits, ulimits, nofile, x-app, image, logging, restart (+1 more)

### Community 157 - "browser_hub.js"
Cohesion: 0.22
Nodes (4): assert, { chromium }, errors, fs

### Community 158 - "browser_student.js"
Cohesion: 0.25
Nodes (5): assert, { chromium }, errors, fs, SCALE

### Community 159 - "services"
Cohesion: 0.29
Nodes (6): environment, image, profiles, name, services, dump

### Community 160 - "browser_roles_lib.js"
Cohesion: 0.40
Nodes (4): activate(), api, call(), crypto

### Community 162 - "install.sh"
Cohesion: 0.83
Nodes (3): main(), install.sh script, up()

### Community 164 - "OCR Benchmark & Student Feature Expansion"
Cohesion: 0.67
Nodes (3): OCR Benchmark & Student Feature Expansion, Real-Image OCR Benchmark (Before vs After), Single-Pass `/api/ocr/auto` Flow

## Knowledge Gaps
- **1 isolated node(s):** `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 833 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IndexedDB v2 New Object Stores` connect `_run_ocr_file` to `calc-engine.js`, `OCR Benchmark & Student Feature Expansion`?**
  _High betweenness centrality (0.115) - this node is a cross-community bridge._
- **What connects `RFC-5545` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `_col` be split into smaller, more focused modules?**
  _Cohesion score 0.13978494623655913 - nodes in this community are weakly interconnected._
- **Why does `courseKey()` connect `calc-engine.js` to `_run_ocr_file`, `assistant-brain.js`, `transcript-import.js`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.02564102564102564 - nodes in this community are weakly interconnected._
- **Why does `_run_ocr_file()` connect `_run_ocr_file` to `cv2`, `engines.py`, `app.py`, `os`, `auto_correct_universal`, `OcrQueue`, `test_phone_ocr.py`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Should `engines.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06836158192090395 - nodes in this community are weakly interconnected._