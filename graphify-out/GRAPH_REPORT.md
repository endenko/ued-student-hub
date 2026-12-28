# Graph Report - ued-student-hub  (2026-12-28)

## Corpus Check
- 183 files · ~269,894 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 35 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 3)

## Summary
- 3289 nodes · 8692 edges · 175 communities (142 shown, 33 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 227 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1d2b0a7e`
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
- putItem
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
- calendar_feed.py
- extract_term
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
- bn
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
- assistant.js
- .update
- mongo
- Properties
- hub_auth.py
- RealOcrSamplesTests
- simulator.js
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
- main.js
- test_student_plan.py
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
- .register
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- transcript-import.js
- grade-forms.js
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
- ui.js
- sw.js
- auto_correct_universal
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
- grades.js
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
- parse_plan
- install.sh
- ref_node_fs
- rs
- backup.sh
- build_ued_courses.py
- test_calc_parity.py
- parse_handwriting
- knowledge.js
- personal_backup
- ._drawDataset
- test_calendar_feed.py
- _ocr_switch
- Smart Credit Planner, Course Recommender & Theme System

## God Nodes (most connected - your core abstractions)
1. `esc()` - 139 edges
2. `icon()` - 96 edges
3. `toast()` - 91 edges
4. `renderIcons()` - 80 edges
5. `putItem()` - 74 edges
6. `getAll()` - 72 edges
7. `Js` - 72 edges
8. `An` - 63 edges
9. `Ns` - 58 edges
10. `openModal()` - 49 edges

## Surprising Connections (you probably didn't know these)
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `2. Theme & 6 Color Palettes (`static/app/theme.js`)` --references--> `deriveCustomPalette()`  [INFERRED]
  docs/obsidian/09-Credit-Planner-and-Theme-System.md → static/app/theme.js
- `Quyết định cần nhớ` --references--> `localIso()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → static/app/hub/agenda.js
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py

## Import Cycles
- None detected.

## Communities (175 total, 33 thin omitted)

### Community 0 - "_col"
Cohesion: 0.14
Nodes (21): _col(), _load(), _public(), cv_delete(), cv_get(), drl_delete(), drl_get(), audit_list() (+13 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.02
Nodes (87): ai(), an(), ao(), at(), be(), beforeDatasetDraw(), beforeDatasetsDraw(), beforeDraw() (+79 more)

### Community 2 - "cv2"
Cohesion: 0.07
Nodes (42): _contrast(), _crop_content(), _deskew(), _downscale(), _fit_side(), _is_heic(), looks_like_phone_capture(), _open_pil() (+34 more)

### Community 3 - "engines.py"
Cohesion: 0.10
Nodes (22): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _google_is_available(), google_words(), handwriting_words(), _hybrid_once() (+14 more)

### Community 4 - "Js"
Cohesion: 0.07
Nodes (5): Ae(), d(), Js, qs(), Xs()

### Community 5 - "conduct.js"
Cohesion: 0.10
Nodes (46): getAll(), getCurrentSemester(), getProfile(), push(), refreshAlerts(), classList(), identity, renderConduct() (+38 more)

### Community 6 - "esc"
Cohesion: 0.15
Nodes (49): renderAdvisor(), casesTab(), classTab(), conductTab(), home(), noticesTab(), openCaseForm(), row() (+41 more)

### Community 7 - "api_v2.py"
Cohesion: 0.05
Nodes (48): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+40 more)

### Community 8 - "putItem"
Cohesion: 0.12
Nodes (43): RFC-5545, buildIcsText(), downloadBlob(), exportGradesExcel(), exportIcsCalendar(), exportJsonBackup(), icsEscape(), icsStamp() (+35 more)

### Community 9 - "icon"
Cohesion: 0.26
Nodes (25): googleCalendarLink(), detectExamConflictsWithTimetable(), uid(), attachCourseAutocomplete(), closeModal(), confirmDialog(), formatCountdown(), icon() (+17 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (11): As(), Bn(), _calculateBarValuePixels(), initialize(), Ls(), Ns, g(), Rs() (+3 more)

### Community 11 - "db.py"
Cohesion: 0.06
Nodes (29): _build_course_index(), _catalog(), clear_lookup_cache(), connect_mongo(), course_index(), db_status(), get_db_name(), get_mongo_db() (+21 more)

### Community 12 - "app.py"
Cohesion: 0.06
Nodes (50): api_academics(), api_advise(), api_components(), api_drl(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup() (+42 more)

### Community 13 - "va"
Cohesion: 0.05
Nodes (11): _a(), Ci(), Cs, Eo, Oi(), Os, Si(), start() (+3 more)

### Community 14 - "calc-engine.js"
Cohesion: 0.17
Nodes (23): BANDS_1473, BANDS_1586, calculateAcademicStats(), classifyGpa(), courseKey(), downgradeRank(), graduationRank(), letterFromScore10() (+15 more)

### Community 15 - "l"
Cohesion: 0.10
Nodes (19): _calculateBarIndexPixels(), Fn(), getLabelAndValue(), getMaxOverflow(), _getRuler(), _getStackCount(), _getStackIndex(), _getStacks() (+11 more)

### Community 16 - "Zt"
Cohesion: 0.09
Nodes (15): Bt(), Ft(), Gt(), It(), jt(), kt(), mt(), qt() (+7 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.14
Nodes (12): assert, { chromium }, enter(), errors, FIRST, fs, LAST, signIn() (+4 more)

### Community 18 - "os"
Cohesion: 0.05
Nodes (7): CampusAndFocusTests, _rss_kb(), _catalog(), main(), _ocr_pdf(), _urls(), _words()

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "a"
Cohesion: 0.09
Nodes (12): a(), aa(), afterDatasetsUpdate(), determineDataLimits(), Di(), getValueForPixel(), j(), ko (+4 more)

### Community 21 - "re"
Cohesion: 0.14
Nodes (28): _blob(), _code(), _day(), _detect_exam_type(), _explode(), _extract_inline_periods_and_weeks(), _header_kind(), _iso_date() (+20 more)

### Community 22 - "_run_ocr_file"
Cohesion: 0.11
Nodes (23): _run_ocr_file(), _attach_detection(), _build_schedule_payload(), _build_summary_payload(), _build_transcript_payload(), _engine_name(), term_label(), Core God Nodes (Graphify AST) (+15 more)

### Community 23 - "timetable.js"
Cohesion: 0.19
Nodes (37): currentWeekNumber(), detectConflicts(), shortDayLabel(), toMinutes(), vnDayFromDate(), weekdayLabel(), addDays(), buildAgenda() (+29 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "n"
Cohesion: 0.08
Nodes (35): addElements(), b(), Do(), e(), ei(), es(), fs(), g() (+27 more)

### Community 26 - "regulations.py"
Cohesion: 0.11
Nodes (19): _bands(), _classify_drl(), component_result(), _course_key(), _d(), _downgrade(), drl_result(), hang_tot_nghiep() (+11 more)

### Community 27 - "An"
Cohesion: 0.11
Nodes (3): An, f(), Mn()

### Community 28 - "no"
Cohesion: 0.08
Nodes (10): Bi(), configure(), eo(), Fi(), Fo(), _getTimestampsForTable(), no, nt() (+2 more)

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
Cohesion: 0.17
Nodes (21): auth_url(), build_ics(), _clock(), ensure_tables(), ensure_ued_calendar(), exchange_code(), google_session(), _ics_escape() (+13 more)

### Community 35 - "extract_term"
Cohesion: 0.18
Nodes (11): _clean_raw_name(), extract_term(), _fold_line(), parse_computer(), _row_from_parts(), _skip_ocr_line(), IndexedDB v2 New Object Stores, OCR Benchmark & Student Feature Expansion (+3 more)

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
Cohesion: 0.09
Nodes (9): build(), build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), XlsxTests (+1 more)

### Community 40 - "renderCreditPlanner"
Cohesion: 0.19
Nodes (25): creditLimits(), loadLevel(), matchProgram(), nextTerm(), plain(), termNumber(), yearOf(), semesterShortLabel() (+17 more)

### Community 41 - "OcrQueue"
Cohesion: 0.14
Nodes (6): _load_recent(), _mean(), OcrQueue, _save_recent(), _trim_memory(), QueueTests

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
Nodes (22): mountImageEditor(), draw(), getTransformedCanvas(), toast(), lessonKey(), modeMetaById(), renderOcrCenter(), activeEffectiveMode() (+14 more)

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
Cohesion: 0.10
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
Cohesion: 0.16
Nodes (10): ct(), ge(), gs(), ms(), ps(), _s(), vs(), we() (+2 more)

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "rapid_words"
Cohesion: 0.14
Nodes (6): _get_rapid(), rapid_words(), _release_ocr_memory(), attach_catalog(), _load_font(), OcrQaSuiteTests

### Community 63 - "assistant-brain.js"
Cohesion: 0.10
Nodes (35): allCourses(), ask(), classLine(), COMMON, dayIn(), daysTo(), detect(), examLine() (+27 more)

### Community 64 - "assistant.js"
Cohesion: 0.18
Nodes (24): context, GROUPS, load(), renderAssistant(), answer(), askAi(), fromHit(), run() (+16 more)

### Community 65 - ".update"
Cohesion: 0.17
Nodes (3): dt(), ke(), wn()

### Community 66 - "mongo"
Cohesion: 0.22
Nodes (9): MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart, volumes (+1 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "hub_auth.py"
Cohesion: 0.16
Nodes (17): accounts_create(), accounts_list(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password(), create_account() (+9 more)

### Community 70 - "simulator.js"
Cohesion: 0.26
Nodes (19): bandsForRule(), nearestLetter(), requiredGpaForTarget(), examTargets(), improveOptions(), markOf(), planForTarget(), whatIf() (+11 more)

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

### Community 92 - "main.js"
Cohesion: 0.14
Nodes (30): getSettings(), accountPage(), changePassword(), logout(), renderLogin(), ROLES, applyRole(), homeOf() (+22 more)

### Community 93 - "test_student_plan.py"
Cohesion: 0.17
Nodes (5): agenda(), AgendaTests, js(), lesson(), StudyPathTests

### Community 94 - "s"
Cohesion: 0.10
Nodes (12): bo, De(), H(), ii(), js(), label(), mo(), ne() (+4 more)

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
Cohesion: 0.21
Nodes (16): assessRisk(), courseId(), CUM_WARN, fmt(), gpaToStaySafe(), graduationChecklist(), graduationForecast(), letterOf() (+8 more)

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - ".register"
Cohesion: 0.19
Nodes (4): ce(), de, he(), Qs

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 109 - "transcript-import.js"
Cohesion: 0.23
Nodes (17): COLUMNS, findHeader(), NAMES, norm(), parseCsv(), parseXlsx(), readTable(), toStudents() (+9 more)

### Community 110 - "grade-forms.js"
Cohesion: 0.23
Nodes (15): ruleForCohort(), combineParts(), cohortYear(), textToRows(), ACTIONS, dec(), DEFAULT_PARTS, openCourseForm() (+7 more)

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

### Community 122 - "ui.js"
Cohesion: 0.33
Nodes (12): decodeUedRoom(), foldText(), getBuilding(), googleMapsUedUrl(), osmEmbedUrl(), searchBuildings(), UED_ADDRESS, UED_BUILDINGS (+4 more)

### Community 123 - "sw.js"
Cohesion: 0.40
Nodes (3): firedKeys, PRECACHE, reminderItems

### Community 124 - "auto_correct_universal"
Cohesion: 0.18
Nodes (7): auto_correct_universal(), expand_abbr(), all_subjects(), by_code(), clean_course_name(), search_subjects(), NameTests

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

### Community 140 - "grades.js"
Cohesion: 0.32
Nodes (12): formatVnNumber(), optionsOf(), scholarship(), num(), draw(), buildCpaGaugeSvg(), FILTERS, renderGrades() (+4 more)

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
Cohesion: 0.20
Nodes (7): assert, { chromium }, fs, http, ORIGIN, path, TYPES

### Community 156 - "nofile"
Cohesion: 0.22
Nodes (9): ulimits, ulimits, ulimits, nofile, x-app, image, logging, restart (+1 more)

### Community 157 - "browser_hub.js"
Cohesion: 0.22
Nodes (4): assert, { chromium }, errors, fs

### Community 158 - "browser_student.js"
Cohesion: 0.15
Nodes (10): assert, { chromium }, errors, fs, SCALE, assert, { chromium }, errors (+2 more)

### Community 159 - "services"
Cohesion: 0.29
Nodes (6): environment, image, profiles, name, services, dump

### Community 160 - "browser_roles_lib.js"
Cohesion: 0.40
Nodes (4): activate(), api, call(), crypto

### Community 161 - "parse_plan"
Cohesion: 0.29
Nodes (6): _code(), _hoc_ky_header(), parse_plan(), _semester_number(), PlanParseTests, word()

### Community 162 - "install.sh"
Cohesion: 0.83
Nodes (3): main(), install.sh script, up()

### Community 166 - "build_ued_courses.py"
Cohesion: 0.36
Nodes (4): clean_name(), main(), parse_page(), strip()

### Community 167 - "test_calc_parity.py"
Cohesion: 0.39
Nodes (3): CalcParityTests, _run_js_calc(), _to_py_courses()

### Community 168 - "parse_handwriting"
Cohesion: 0.29
Nodes (4): _grades_from_tail(), parse_handwriting(), quy_doi_chuan(), _split_handwriting_line()

### Community 169 - "knowledge.js"
Cohesion: 0.33
Nodes (5): CRISIS, grams(), STOP, STOP_VN, SYN

### Community 174 - "Smart Credit Planner, Course Recommender & Theme System"
Cohesion: 0.67
Nodes (3): 1. Credit Planner & Course Recommender (`POST /api/academic/planner/recommend`), 2. Theme & 6 Color Palettes (`static/app/theme.js`), Smart Credit Planner, Course Recommender & Theme System

## Knowledge Gaps
- **1 isolated node(s):** `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 843 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IndexedDB v2 New Object Stores` connect `extract_term` to `calc-engine.js`, `_run_ocr_file`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **What connects `RFC-5545` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `_col` be split into smaller, more focused modules?**
  _Cohesion score 0.13978494623655913 - nodes in this community are weakly interconnected._
- **Why does `courseKey()` connect `calc-engine.js` to `extract_term`, `assistant-brain.js`, `simulator.js`, `transcript-import.js`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.02360688956433637 - nodes in this community are weakly interconnected._
- **Why does `_run_ocr_file()` connect `_run_ocr_file` to `cv2`, `engines.py`, `app.py`, `os`, `extract_term`, `parse_handwriting`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `cv2` be split into smaller, more focused modules?**
  _Cohesion score 0.06807511737089202 - nodes in this community are weakly interconnected._