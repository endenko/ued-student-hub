# Graph Report - ued-student-hub  (2026-12-29)

## Corpus Check
- 226 files · ~325,345 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 40 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 5)

## Summary
- 4425 nodes · 11518 edges · 218 communities (183 shown, 35 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 388 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6bbbeb66`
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
- unittest
- putItem
- opencv.js
- Ns
- ortWasmThreaded
- app.py
- va
- seed_from_csv
- readLatin1String
- Zt
- browser_roles.js
- ort.wasm.min.js
- boards.js
- parse_computer
- re
- ocr_summary.py
- timetable.js
- studio.js
- main.js
- summarize
- An
- no
- script.js
- solver.py
- study-hub.js
- advising.py
- NativeBridge.java
- calendar_feed.py
- android_app.js
- newsfeed.py
- _LocalMongoCollection
- options
- LocalOCR.py
- phat-hanh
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
- round1
- Properties
- student_directory.py
- renderCreditPlanner
- crop.js
- rs
- sn
- Properties
- rapid_words
- assistant-brain.js
- portfolio.js
- hub_auth.py
- mongo
- Properties
- _iso
- _strftime
- UED Student Hub
- prepare
- user-data.sh
- transcript-import.js
- test_hub_risk.py
- ocr
- steps
- throwBindingError
- services
- __emval_register
- ocr-center.js
- a
- ci.yml
- Properties
- academics-ui.js
- En
- cpa_outlook
- proxy
- SecurityGroupIngress
- grade-ocr
- jobs
- theme.js
- test_student_plan.py
- test_mongodb_migration.py
- HubTests
- v
- on
- with
- ApiV2Tests
- healthcheck
- Cs
- api_v2.py
- schedule-ui.js
- _this
- browser_workflow.js
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- sign_in
- db.py
- OcrRouteTests
- app.py
- android_app.sh
- UED Student Hub
- template.yml
- Address
- os
- VpcId
- Structured Backend APIs (`api_v2.py` + `app.py`)
- SecretName
- Zone
- createWasm
- sw.js
- schedule-paste.js
- browser_data.js
- n
- DistributionConfig
- DataVolumeGb
- Properties
- conduct.js
- parse_plan
- Properties
- Outputs
- Deploy on one free-tier EC2 instance
- UED Calculate — Smart Student Academic Companion
- System & Data Architecture
- Deep Focus 40-20, Focus Lock & UED Campus Map
- MongoDB Atlas (PyMongo) Migration
- registerType
- table-file.js
- Ebs
- Đóng gói app Android
- browser_app_shell.js
- Rules
- Outputs
- browser_hub.js
- AlarmEmail
- BorderGroup
- ref_node_fs
- callRuntimeCallbacks
- install.sh
- ref_node_assert
- worker.js
- backup.sh
- test_bad_requests.py
- _col
- makeClassHandle
- SummaryTests
- wa
- openModal
- l
- Domain
- aws/build.py
- Statement
- Parameters
- limits_config.py
- hd
- Repository Audit & Feature Mapping
- _run_ocr_file
- grid.js
- prepare.js
- reader.js
- test_lambda.py
- Parameters
- Resources
- Properties
- Variables
- OriginAccessControlConfig
- InstanceType
- ScanHeaders
- Properties
- RepoRef
- test_calc_parity.py
- RepoUrl
- template.yaml
- Origins
- ReadSite
- _browser_guards
- PlannerAndThemesTests
- Api
- DefaultCacheBehavior
- WebLogs
- Eo
- mountImageEditor
- Logs
- AdminPassword
- CodeKey
- Domain
- MongoUri
- OriginSecret
- export_xlsx.py
- RealOcrSamplesTests
- browser_advising.js
- Flashcards, Global Quick Search & Roadmap Registration
- PhoneScanTests

## God Nodes (most connected - your core abstractions)
1. `esc()` - 160 edges
2. `icon()` - 113 edges
3. `toast()` - 108 edges
4. `renderIcons()` - 88 edges
5. `ortWasmThreaded()` - 87 edges
6. `putItem()` - 85 edges
7. `getAll()` - 77 edges
8. `Js` - 72 edges
9. `_col()` - 72 edges
10. `Oa()` - 64 edges

## Surprising Connections (you probably didn't know these)
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `Quyết định cần nhớ` --references--> `advanceSemester()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → static/app/db.js
- `Quyết định cần nhớ` --references--> `clearDemoData()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → static/app/db.js
- `Giới hạn cần biết` --references--> `cloudOcr()`  [INFERRED]
  deploy/aws/serverless/README.md → static/app/views/ocr-center.js

## Import Cycles
- None detected.

## Communities (218 total, 35 thin omitted)

### Community 0 - "hub.py"
Cohesion: 0.08
Nodes (24): _ai_system(), _ask_ai(), log_in_limits(), _hub_error(), _load(), _public(), storage_ready(), working_days() (+16 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.02
Nodes (104): addElements(), ai(), an(), ao(), at(), be(), beforeDatasetDraw(), beforeDatasetsDraw() (+96 more)

### Community 2 - "cv2"
Cohesion: 0.06
Nodes (51): _blue(), _contrast(), _crop_content(), _deskew(), _downscale(), _even_light(), _find_quad(), _fit_area() (+43 more)

### Community 3 - "engines.py"
Cohesion: 0.09
Nodes (23): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _google_is_available(), google_words(), handwriting_words(), _hybrid_once() (+15 more)

### Community 4 - "Js"
Cohesion: 0.06
Nodes (9): Ae(), buildTicks(), d(), init(), Js, po(), x(), Xs() (+1 more)

### Community 5 - "_col"
Cohesion: 0.07
Nodes (38): advisors(), _my_lecturers(), _public_slot(), slots_create(), slots_list(), students_search(), _waits(), class_key() (+30 more)

### Community 6 - "esc"
Cohesion: 0.11
Nodes (81): bulkForm(), day(), lateTasks(), planBlock(), printCase(), slotsTab(), templateField(), TEMPLATES (+73 more)

### Community 7 - "unittest"
Cohesion: 0.14
Nodes (5): sign_in(), student(), DirectoryTests, FakeApi, vn()

### Community 8 - "putItem"
Cohesion: 0.08
Nodes (76): RFC-5545, buildIcsText(), downloadBlob(), exportIcsCalendar(), exportJsonBackup(), icsEscape(), icsStamp(), importJsonBackup() (+68 more)

### Community 9 - "opencv.js"
Cohesion: 0.03
Nodes (47): abort(), _abort(), addFunctionWasm(), alignUp(), allocate(), assert(), Circle(), _clock_gettime() (+39 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (12): As(), Bn(), _calculateBarValuePixels(), getLabelAndValue(), initialize(), Ls(), Ns, g() (+4 more)

### Community 11 - "ortWasmThreaded"
Cohesion: 0.07
Nodes (47): ortWasmThreaded(), ac(), $b(), bc(), cc(), db(), dc(), eb() (+39 more)

### Community 12 - "app.py"
Cohesion: 0.05
Nodes (43): api_academics(), api_export_xlsx(), api_gpa_series(), api_lookup(), api_match(), api_ocr_auto(), api_ocr_cpa(), api_ocr_examination() (+35 more)

### Community 13 - "va"
Cohesion: 0.07
Nodes (16): _a(), f(), generateLabels(), getCenterPoint(), gs(), Hs, Ie(), ki() (+8 more)

### Community 14 - "seed_from_csv"
Cohesion: 0.13
Nodes (15): health(), clear_lookup_cache(), connect_mongo(), db_status(), get_db_name(), get_mongo_db(), get_mongo_uri(), init_db() (+7 more)

### Community 15 - "readLatin1String"
Cohesion: 0.12
Nodes (34): craftInvokerFunction(), __embind_finalize_value_array(), __embind_finalize_value_object(), __embind_register_class(), __embind_register_class_class_function(), unboundTypesHandler(), __embind_register_class_constructor(), __embind_register_class_function() (+26 more)

### Community 16 - "Zt"
Cohesion: 0.09
Nodes (15): Bt(), Ft(), Gt(), It(), jt(), kt(), mt(), qt() (+7 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.15
Nodes (10): assert, { chromium }, errors, FIRST, fs, LAST, noSideScroll(), PHONE (+2 more)

### Community 18 - "ort.wasm.min.js"
Cohesion: 0.07
Nodes (9): data(), ensureValid(), fetchModelAndCopyToWasmMemory(), getData(), gpuBuffer(), loadModel(), mlTensor(), reshape() (+1 more)

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "parse_computer"
Cohesion: 0.07
Nodes (32): _attach_detection(), auto_correct_universal(), _build_handwriting_payload(), _build_schedule_payload(), _build_summary_payload(), _build_transcript_payload(), _clean_raw_name(), expand_abbr() (+24 more)

### Community 21 - "re"
Cohesion: 0.08
Nodes (36): lookup_courses(), search_subjects(), attach_catalog(), _blob(), _code(), _day(), _detect_exam_type(), _explode() (+28 more)

### Community 22 - "ocr_summary.py"
Cohesion: 0.09
Nodes (15): annotate_transcript_rows(), _avg_conf(), detect_screenshot_type(), _extract_classification(), _fold_keep_punct(), _num_from(), parse_component_scores(), grab() (+7 more)

### Community 23 - "timetable.js"
Cohesion: 0.13
Nodes (54): Quyết định cần nhớ, googleCalendarLink(), currentWeekNumber(), detectConflicts(), detectExamConflictsWithTimetable(), parseNumberList(), toMinutes(), vnDayFromDate() (+46 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "main.js"
Cohesion: 0.15
Nodes (32): accountPage(), changePassword(), logout(), renderLogin(), ROLES, applyRole(), getSession(), homeOf() (+24 more)

### Community 26 - "summarize"
Cohesion: 0.20
Nodes (19): _attempt_sort(), _bands(), _course_key(), _d(), _downgrade(), hang_tot_nghiep(), hoc_luc(), _merge_summer_warnings() (+11 more)

### Community 27 - "An"
Cohesion: 0.06
Nodes (10): An, dt(), fe(), ke(), ks(), Mn(), Sn(), Tn() (+2 more)

### Community 28 - "no"
Cohesion: 0.04
Nodes (21): a(), bo, configure(), determineDataLimits(), Di(), eo(), Fo(), _getTimestampsForTable() (+13 more)

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.10
Nodes (21): api_semester_options(), _assign(), _best_under_cap(), _ck_for(), component_score(), cpa(), _d(), _downgrade() (+13 more)

### Community 31 - "study-hub.js"
Cohesion: 0.19
Nodes (27): setFocusLock(), acquireWakeLock(), addDaysIso(), AMBIENT_MODES, computeFocusScore(), computeStreak(), currentPhaseTotalMin(), formatClock() (+19 more)

### Community 32 - "advising.py"
Cohesion: 0.15
Nodes (14): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+6 more)

### Community 33 - "NativeBridge.java"
Cohesion: 0.07
Nodes (3): MainActivity, OnBackPressedCallback, NativeBridge

### Community 34 - "calendar_feed.py"
Cohesion: 0.10
Nodes (28): calendar_ics(), google_calendar_callback(), google_calendar_start(), google_calendar_status(), google_calendar_sync(), auth_url(), build_ics(), _clock() (+20 more)

### Community 35 - "android_app.js"
Cohesion: 0.21
Nodes (11): adb(), { _android }, assert, bad, { execFileSync }, fs, sh(), shot() (+3 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.12
Nodes (14): api_news(), build_board(), categorize(), _clean(), extract_dates(), _fetch_wp(), _fold(), get_board() (+6 more)

### Community 37 - "_LocalMongoCollection"
Cohesion: 0.12
Nodes (5): _apply_projection(), _LocalCursor, _LocalMongoCollection, _LocalMongoDatabase, _match_filter()

### Community 38 - "options"
Cohesion: 0.10
Nodes (25): command, image, logging, restart, driver, options, logging, name (+17 more)

### Community 39 - "LocalOCR.py"
Cohesion: 0.20
Nodes (12): auto_correct_universal(), get_db_connection(), home(), no_accent_vietnamese(), parse_computer(), parse_handwriting(), perform_local_ocr_computer(), process_ocr() (+4 more)

### Community 40 - "phat-hanh"
Cohesion: 0.17
Nodes (12): GH_REPO, GH_TOKEN, SHA, TAG, phat-hanh, permissions, contents, env (+4 more)

### Community 41 - "OcrQueue"
Cohesion: 0.14
Nodes (5): _mean(), OcrQueue, _save_recent(), _trim_memory(), QueueTests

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
Cohesion: 0.16
Nodes (29): semesterOfCodes(), weekStartFits(), shrinkForUpload(), canScanHere(), lessonKey(), markReviewTable(), modeMetaById(), renderOcrCenter() (+21 more)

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
Cohesion: 0.15
Nodes (6): Advising, Base, CaseTests, ConductTests, DataTests, TicketTests

### Community 54 - "round1"
Cohesion: 0.15
Nodes (11): api_components(), api_drl(), _classify_drl(), component_result(), drl_result(), letter_from_score10(), round1(), letter_of() (+3 more)

### Community 55 - "Properties"
Cohesion: 0.12
Nodes (17): Properties, Type, ResourceLocations, ResourceTypes, Schedules, TargetTags, Description, ExecutionRoleArn (+9 more)

### Community 56 - "student_directory.py"
Cohesion: 0.12
Nodes (7): handler(), DirectoryDown, enabled(), _fetch(), lookup(), _NoRedirect, _pick()

### Community 57 - "renderCreditPlanner"
Cohesion: 0.24
Nodes (20): programsFor(), creditLimits(), loadLevel(), matchProgram(), nextTerm(), plain(), termNumber(), yearOf() (+12 more)

### Community 58 - "crop.js"
Cohesion: 0.35
Nodes (16): bindOnce(), clamp(), close(), exportJpeg(), fitScale(), onDown(), onMove(), onUp() (+8 more)

### Community 60 - "sn"
Cohesion: 0.39
Nodes (3): nn(), on(), sn

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "rapid_words"
Cohesion: 0.12
Nodes (10): _get_rapid(), rapid_words(), _release_ocr_memory(), parse_exam(), _load_font(), OcrQaSuiteTests, ExamParseTests, TimetableImageTests (+2 more)

### Community 63 - "assistant-brain.js"
Cohesion: 0.09
Nodes (36): allCourses(), ask(), classesOn(), classLine(), COMMON, dayIn(), daysTo(), detect() (+28 more)

### Community 64 - "portfolio.js"
Cohesion: 0.08
Nodes (53): context, GROUPS, load(), renderAssistant(), answer(), askAi(), drawTickets(), fromHit() (+45 more)

### Community 65 - "hub_auth.py"
Cohesion: 0.20
Nodes (14): accounts_list(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password(), current(), _first_admin() (+6 more)

### Community 66 - "mongo"
Cohesion: 0.15
Nodes (13): ulimits, MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart (+5 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "_iso"
Cohesion: 0.23
Nodes (12): cases_bulk(), slots_book(), _classes(), create_account(), temp_password(), _iso(), _new(), cases_create() (+4 more)

### Community 69 - "_strftime"
Cohesion: 0.11
Nodes (23): __addDays(), __arraySum(), ccall(), convertReturnValue(), demangle(), __embind_register_std_string(), getCFunc(), intArrayFromString() (+15 more)

### Community 70 - "UED Student Hub"
Cohesion: 0.12
Nodes (14): Giới hạn cần biết, Student Hub trên AWS, chạy ở địa chỉ phụ, Đưa bản mới lên, Ba vai trò, Bảo mật & Quyền riêng tư, Chạy nhanh trên máy local, Còn phải chốt với Trường, Cấu trúc dự án (+6 more)

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "transcript-import.js"
Cohesion: 0.28
Nodes (16): isConditionCourse(), letterFromScore10(), roundHalfUp1(), findHeader(), norm(), toStudents(), guessRow(), kindOf() (+8 more)

### Community 74 - "test_hub_risk.py"
Cohesion: 0.06
Nodes (17): assess(), course(), js(), ParityTests, RiskTests, SwitchTests, TargetTests, PortalGradePage (+9 more)

### Community 75 - "ocr"
Cohesion: 0.17
Nodes (13): depends_on, prepare, redis, command, cpu_shares, cpus, depends_on, image (+5 more)

### Community 76 - "steps"
Cohesion: 0.23
Nodes (14): steps, steps, OCR_LIGHT, UED_ORIGIN, VERSION_CODE, steps, steps, env (+6 more)

### Community 77 - "throwBindingError"
Cohesion: 0.16
Nodes (18): attachFinalizer(), ClassHandle_clone(), ClassHandle_delete(), ClassHandle_deleteLater(), constNoSmartPtrRawPointerToWireType(), detachFinalizer(), _embind_repr(), flushPendingDeletes() (+10 more)

### Community 78 - "services"
Cohesion: 0.17
Nodes (11): key, value, services, buildCommand, envVars, healthCheckPath, name, plan (+3 more)

### Community 79 - "__emval_register"
Cohesion: 0.13
Nodes (19): createNamedFunction(), __embind_register_enum_value(), __emval_addMethodCaller(), __emval_as(), __emval_call_void_method(), __emval_get_method_caller(), __emval_get_property(), __emval_lookupTypes() (+11 more)

### Community 80 - "ocr-center.js"
Cohesion: 0.22
Nodes (12): CannotScanHere, pixels(), readerSaved(), readImage(), SCAN_VERSION, scanHere(), stop(), EXTRA (+4 more)

### Community 81 - "a"
Cohesion: 0.25
Nodes (8): a(), Aa(), Ba(), hb(), Ia(), ob(), Xa(), ya()

### Community 82 - "ci.yml"
Cohesion: 0.28
Nodes (4): concurrency, cancel-in-progress, group, name

### Community 83 - "Properties"
Cohesion: 0.18
Nodes (11): DependsOn, Properties, Type, DestinationCidrBlock, GatewayId, RouteTableId, SubnetId, DefaultRoute (+3 more)

### Community 85 - "academics-ui.js"
Cohesion: 0.38
Nodes (10): escape(), fmt(), loadNews(), partEditor(), payload(), refreshAcademics(), renderNews(), renderSummary() (+2 more)

### Community 87 - "cpa_outlook"
Cohesion: 0.16
Nodes (7): cpa_outlook(), consider(), walk(), _credits_afford(), _credits_until(), retake_downgrade_note(), OutlookTests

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
Cohesion: 0.14
Nodes (14): needs, runs-on, timeout-minutes, runs-on, timeout-minutes, jobs, android, apk (+6 more)

### Community 92 - "theme.js"
Cohesion: 0.23
Nodes (12): 1. Credit Planner & Course Recommender (`POST /api/academic/planner/recommend`), 2. Theme & 6 Color Palettes (`static/app/theme.js`), Smart Credit Planner, Course Recommender & Theme System, applyTheme(), clampByte(), deriveCustomPalette(), getPalette(), hexToRgb() (+4 more)

### Community 93 - "test_student_plan.py"
Cohesion: 0.17
Nodes (5): agenda(), AgendaTests, js(), lesson(), StudyPathTests

### Community 96 - "v"
Cohesion: 0.16
Nodes (15): ab(), bb(), cb(), lb(), Nb(), pb(), qa(), qb() (+7 more)

### Community 97 - "on"
Cohesion: 0.22
Nodes (9): origin, on, pull_request, push, workflow_dispatch, description, required, branches (+1 more)

### Community 98 - "with"
Cohesion: 0.12
Nodes (17): with, api-level, arch, cache, disable-animations, distribution, emulator-options, java-version (+9 more)

### Community 100 - "healthcheck"
Cohesion: 0.50
Nodes (8): healthcheck, interval, retries, start_period, test, timeout, healthcheck, healthcheck

### Community 101 - "Cs"
Cohesion: 0.12
Nodes (3): bt, Cs, Os

### Community 102 - "api_v2.py"
Cohesion: 0.05
Nodes (49): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+41 more)

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - "browser_workflow.js"
Cohesion: 0.18
Nodes (6): assert, { chromium }, errors, fs, PHONE, WIDE

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 110 - "db.py"
Cohesion: 0.10
Nodes (26): api_faculties(), api_stats(), all_subjects(), _build_course_index(), by_code(), _catalog(), clean_course_name(), _codes() (+18 more)

### Community 112 - "app.py"
Cohesion: 0.25
Nodes (7): excludeFiles, maxDuration, memory, framework, functions, app.py, headers

### Community 113 - "android_app.sh"
Cohesion: 0.40
Nodes (4): ADMIN_PASSWORD, BASE, OUT, android_app.sh script

### Community 114 - "UED Student Hub"
Cohesion: 0.10
Nodes (17): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Nối API mã sinh viên, Student Hub trên AWS, Sức chịu tải, Chạy bản 0 đồng: Vercel Hobby và MongoDB Atlas Free, Giới hạn cần biết (+9 more)

### Community 115 - "template.yml"
Cohesion: 0.33
Nodes (5): AWSTemplateFormatVersion, Conditions, HasAlarm, InLocalZone, Description

### Community 116 - "Address"
Cohesion: 0.33
Nodes (6): DependsOn, Properties, Type, Domain, NetworkBorderGroup, Address

### Community 117 - "os"
Cohesion: 0.04
Nodes (21): files(), main(), _load_recent(), main(), main(), scan(), score(), CampusAndFocusTests (+13 more)

### Community 118 - "VpcId"
Cohesion: 0.25
Nodes (8): Properties, Type, InternetGatewayId, VpcId, GatewayAttachment, Routes, Properties, Type

### Community 119 - "Structured Backend APIs (`api_v2.py` + `app.py`)"
Cohesion: 0.33
Nodes (6): Academic APIs, API Contracts & Technical Risks, OCR APIs (shared queue + rate limit), Schedule, Exam, Reminder & Export APIs, Structured Backend APIs (`api_v2.py` + `app.py`), Technical Risks & Mitigations

### Community 120 - "SecretName"
Cohesion: 0.40
Nodes (5): SecretName, AllowedPattern, Default, Description, Type

### Community 121 - "Zone"
Cohesion: 0.40
Nodes (5): Zone, AllowedPattern, Default, Description, Type

### Community 122 - "createWasm"
Cohesion: 0.20
Nodes (14): addRunDependency(), createWasm(), instantiateArrayBuffer(), instantiateAsync(), receiveInstance(), receiveInstantiatedSource(), getBinary(), getBinaryPromise() (+6 more)

### Community 123 - "sw.js"
Cohesion: 0.40
Nodes (3): firedKeys, PRECACHE, reminderItems

### Community 124 - "schedule-paste.js"
Cohesion: 0.36
Nodes (11): dayOf(), DAYS, exam(), headerOf(), numbersIn(), pastedRows(), readSchedule(), runs() (+3 more)

### Community 125 - "browser_data.js"
Cohesion: 0.30
Nodes (13): assert, at(), backup(), { chromium }, db(), errors, firstRun(), go() (+5 more)

### Community 126 - "n"
Cohesion: 0.06
Nodes (33): logLevel(), b(), bn, ca(), dn(), Do(), e(), ei() (+25 more)

### Community 127 - "DistributionConfig"
Cohesion: 0.12
Nodes (17): CachePolicyId, Compress, PathPattern, ResponseHeadersPolicyId, TargetOriginId, ViewerProtocolPolicy, Aliases, CacheBehaviors (+9 more)

### Community 128 - "DataVolumeGb"
Cohesion: 0.50
Nodes (4): Default, MinValue, Type, DataVolumeGb

### Community 129 - "Properties"
Cohesion: 0.14
Nodes (14): Condition, Properties, Type, ApiId, IntegrationType, IntegrationUri, PayloadFormatVersion, RouteKey (+6 more)

### Community 130 - "conduct.js"
Cohesion: 0.13
Nodes (35): classList(), identity, renderConduct(), calculate(), evidence(), finalBox(), reviewBox(), save() (+27 more)

### Community 131 - "parse_plan"
Cohesion: 0.29
Nodes (6): _code(), _hoc_ky_header(), parse_plan(), _semester_number(), PlanParseTests, word()

### Community 132 - "Properties"
Cohesion: 0.15
Nodes (13): S3Bucket, S3Key, Architectures, Code, Handler, MemorySize, Role, Runtime (+5 more)

### Community 133 - "Outputs"
Cohesion: 0.17
Nodes (12): Condition, Value, Outputs, DistributionId, SiteBucket, WebName, Website, Value (+4 more)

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

### Community 140 - "registerType"
Cohesion: 0.19
Nodes (11): __embind_register_bool(), __embind_register_enum(), __embind_register_float(), __embind_register_integer(), __embind_register_memory_view(), __embind_register_void(), enumReadValueFromPointer(), floatReadValueFromPointer() (+3 more)

### Community 141 - "table-file.js"
Cohesion: 0.43
Nodes (6): COLUMNS, NAMES, parseCsv(), parseXlsx(), readTable(), unzip()

### Community 142 - "Ebs"
Cohesion: 0.33
Nodes (6): DeviceName, Ebs, Encrypted, VolumeSize, VolumeType, BlockDeviceMappings

### Community 143 - "Đóng gói app Android"
Cohesion: 0.67
Nodes (3): Dựng APK, Phần mã của máy, Đóng gói app Android

### Community 144 - "browser_app_shell.js"
Cohesion: 0.22
Nodes (7): assert, { chromium }, fs, http, ORIGIN, path, TYPES

### Community 146 - "Rules"
Cohesion: 0.17
Nodes (12): Rules, LifecycleConfiguration, PublicAccessBlockConfiguration, BlockPublicAcls, BlockPublicPolicy, IgnorePublicAcls, RestrictPublicBuckets, ExpirationInDays (+4 more)

### Community 156 - "Outputs"
Cohesion: 0.33
Nodes (6): Description, Value, Value, Outputs, ElasticIP, InstanceId

### Community 157 - "browser_hub.js"
Cohesion: 0.15
Nodes (8): assert, { chromium }, errors, fs, activate(), api, call(), crypto

### Community 158 - "AlarmEmail"
Cohesion: 0.50
Nodes (4): Default, Description, Type, AlarmEmail

### Community 159 - "BorderGroup"
Cohesion: 0.50
Nodes (4): Default, Description, Type, BorderGroup

### Community 160 - "ref_node_fs"
Cohesion: 0.09
Nodes (16): html, origin, calendarFile(), assert, { chromium }, assert, { chromium }, fs (+8 more)

### Community 161 - "callRuntimeCallbacks"
Cohesion: 0.31
Nodes (9): addOnPostRun(), addOnPreRun(), callRuntimeCallbacks(), initRuntime(), postRun(), preMain(), preRun(), run() (+1 more)

### Community 162 - "install.sh"
Cohesion: 0.83
Nodes (3): main(), install.sh script, up()

### Community 163 - "ref_node_assert"
Cohesion: 0.13
Nodes (11): assert, { chromium }, errors, fs, SCALE, assert, { chromium }, errors (+3 more)

### Community 164 - "worker.js"
Cohesion: 0.31
Nodes (8): BUNDLED, load(), PARTS, prepare(), queue, say(), startOpenCv(), TOTAL

### Community 167 - "_col"
Cohesion: 0.14
Nodes (39): advisor_nudge(), case_plan(), slots_delete(), student_profile(), ask(), accounts_create(), accounts_update(), audit() (+31 more)

### Community 168 - "makeClassHandle"
Cohesion: 0.29
Nodes (8): downcastPointer(), getBasestPointer(), getInheritedInstance(), makeClassHandle(), RegisteredPointer_fromWireType(), makeDefaultHandle(), throwInternalError(), onComplete()

### Community 170 - "wa"
Cohesion: 0.29
Nodes (7): J(), Ka(), kc(), La(), Na(), wa(), a()

### Community 171 - "openModal"
Cohesion: 0.08
Nodes (85): exportGradesExcel(), BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), courseKey(), downgradeRank() (+77 more)

### Community 172 - "l"
Cohesion: 0.09
Nodes (14): aa(), afterDatasetsUpdate(), Fn(), getMaxOverflow(), Gn(), jn, l(), $n (+6 more)

### Community 173 - "Domain"
Cohesion: 0.50
Nodes (4): AllowedPattern, Description, Type, Domain

### Community 175 - "Statement"
Cohesion: 0.22
Nodes (11): Statement, Version, Statement, AssumeRolePolicyDocument, ManagedPolicyArns, Properties, Action, Condition (+3 more)

### Community 176 - "Parameters"
Cohesion: 0.50
Nodes (4): Default, Type, Parameters, Image

### Community 177 - "limits_config.py"
Cohesion: 0.14
Nodes (5): client_key(), _device(), per_student(), _wide(), LimitTests

### Community 179 - "hd"
Cohesion: 0.67
Nodes (3): dd(), hd(), jd()

### Community 181 - "_run_ocr_file"
Cohesion: 0.14
Nodes (14): _run_ocr_file(), Core God Nodes (Graphify AST), IndexedDB v2 New Object Stores, OCR Benchmark & Student Feature Expansion, Real-Image OCR Benchmark (Before vs After), Single-Pass `/api/ocr/auto` Flow, PhotoPrepareError, prepare_exif_image() (+6 more)

### Community 185 - "test_lambda.py"
Cohesion: 0.24
Nodes (5): event(), handler(), test_direct_calls_are_refused(), test_page_comes_through(), test_real_client_and_public_address()

### Community 186 - "Parameters"
Cohesion: 0.20
Nodes (10): Default, Type, Default, Type, Default, Type, Parameters, AdminLogin (+2 more)

### Community 187 - "Resources"
Cohesion: 0.20
Nodes (10): Condition, Properties, Type, Resources, Distribution, Role, Site, Condition (+2 more)

### Community 188 - "Properties"
Cohesion: 0.22
Nodes (9): ThrottlingBurstLimit, ThrottlingRateLimit, AutoDeploy, DefaultRouteSettings, StageName, Stage, Condition, Properties (+1 more)

### Community 189 - "Variables"
Cohesion: 0.22
Nodes (9): Variables, Environment, HUB_ADMIN_LOGIN, HUB_ADMIN_PASSWORD, MONGODB_DB_NAME, MONGODB_URI, OCR_ENABLED, ORIGIN_SECRET (+1 more)

### Community 190 - "OriginAccessControlConfig"
Cohesion: 0.22
Nodes (9): Condition, Properties, Type, Name, OriginAccessControlOriginType, SigningBehavior, SigningProtocol, OriginAccessControlConfig (+1 more)

### Community 191 - "InstanceType"
Cohesion: 0.50
Nodes (4): Default, Description, Type, InstanceType

### Community 192 - "ScanHeaders"
Cohesion: 0.25
Nodes (8): Items, ResponseHeadersPolicyConfig, ScanHeaders, CustomHeadersConfig, Name, Condition, Properties, Type

### Community 193 - "Properties"
Cohesion: 0.25
Nodes (8): Condition, Properties, Type, Action, FunctionName, Principal, SourceArn, InvokeWeb

### Community 194 - "RepoRef"
Cohesion: 0.50
Nodes (4): RepoRef, AllowedPattern, Default, Type

### Community 195 - "test_calc_parity.py"
Cohesion: 0.22
Nodes (6): _by_hand(), CalcParityTests, _random_transcript(), _run_js_calc(), _run_js_many(), _to_py_courses()

### Community 196 - "RepoUrl"
Cohesion: 0.50
Nodes (4): RepoUrl, AllowedPattern, Default, Type

### Community 197 - "template.yaml"
Cohesion: 0.29
Nodes (6): AWSTemplateFormatVersion, Conditions, HasCode, HasDomain, HasLogs, Description

### Community 198 - "Origins"
Cohesion: 0.29
Nodes (7): Origins, CustomOriginConfig, DomainName, Id, OriginAccessControlId, OriginCustomHeaders, S3OriginConfig

### Community 199 - "ReadSite"
Cohesion: 0.29
Nodes (7): Version, Bucket, PolicyDocument, Condition, Properties, Type, ReadSite

### Community 202 - "Api"
Cohesion: 0.33
Nodes (6): Condition, Properties, Type, Name, ProtocolType, Api

### Community 203 - "DefaultCacheBehavior"
Cohesion: 0.33
Nodes (6): AllowedMethods, CachePolicyId, OriginRequestPolicyId, TargetOriginId, ViewerProtocolPolicy, DefaultCacheBehavior

### Community 204 - "WebLogs"
Cohesion: 0.33
Nodes (6): LogGroupName, RetentionInDays, WebLogs, Condition, Properties, Type

### Community 205 - "Eo"
Cohesion: 0.13
Nodes (5): Bi(), Ci(), Eo, Fi(), zi()

### Community 206 - "mountImageEditor"
Cohesion: 0.67
Nodes (3): mountImageEditor(), draw(), getTransformedCanvas()

### Community 207 - "Logs"
Cohesion: 0.40
Nodes (5): AllowedValues, Default, Description, Type, Logs

### Community 208 - "AdminPassword"
Cohesion: 0.50
Nodes (4): Default, NoEcho, Type, AdminPassword

### Community 209 - "CodeKey"
Cohesion: 0.50
Nodes (4): Default, Description, Type, CodeKey

### Community 210 - "Domain"
Cohesion: 0.50
Nodes (4): Default, Description, Type, Domain

### Community 211 - "MongoUri"
Cohesion: 0.50
Nodes (4): Default, NoEcho, Type, MongoUri

### Community 212 - "OriginSecret"
Cohesion: 0.50
Nodes (4): Default, NoEcho, Type, OriginSecret

### Community 216 - "export_xlsx.py"
Cohesion: 0.11
Nodes (9): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), perform_cloud_ocr_handwriting(), XlsxTests (+1 more)

### Community 225 - "browser_advising.js"
Cohesion: 0.14
Nodes (10): assert, { chromium }, enter(), errors, fs, PHONE, WIDE, enter() (+2 more)

## Knowledge Gaps
- **4 isolated node(s):** `RFC-5545`, `ADMIN_PASSWORD`, `BASE`, `OUT`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1275 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Quyết định cần nhớ` connect `timetable.js` to `_col`, `putItem`, `re`, `renderOcrCenter`, `api_v2.py`, `db.py`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Are the 24 inferred relationships involving `ortWasmThreaded()` (e.g. with `ab()` and `bb()`) actually correct?**
  _`ortWasmThreaded()` has 24 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-5545`, `ADMIN_PASSWORD`, `BASE` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hub.py` be split into smaller, more focused modules?**
  _Cohesion score 0.08181818181818182 - nodes in this community are weakly interconnected._
- **Why does `ortWasmThreaded()` connect `ortWasmThreaded` to `opencv.js`, `a`, `v`, `wa`, `ort-wasm-simd-threaded.mjs`, `hd`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.023407775020678246 - nodes in this community are weakly interconnected._
- **Why does `IndexedDB v2 New Object Stores` connect `_run_ocr_file` to `parse_computer`, `openModal`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._