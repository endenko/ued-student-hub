# Graph Report - ued-student-hub  (2026-12-29)

## Corpus Check
- 225 files · ~323,236 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 40 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 5)

## Summary
- 4407 nodes · 11402 edges · 224 communities (180 shown, 44 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 386 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6326b2d3`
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
- opencv.js
- Ns
- ortWasmThreaded
- app.py
- va
- calc-engine.js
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
- renderIcons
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
- test_schedule_parse.py
- Properties
- risk-engine.js
- renderCreditPlanner
- crop.js
- rs
- l
- Properties
- rapid_words
- assistant-brain.js
- portfolio.js
- hub_auth.py
- mongo
- Properties
- _client_id
- _strftime
- TargetTests
- prepare
- user-data.sh
- transcript-import.js
- test_hub_risk.py
- ocr
- steps
- throwBindingError
- services
- __emval_register
- make.py
- .register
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
- hybrid_words
- HubTests
- v
- on
- with
- ApiV2Tests
- healthcheck
- Cs
- roadmap.py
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
- test_scan_quality.py
- Structured Backend APIs (`api_v2.py` + `app.py`)
- Parameters
- Zone
- createWasm
- sw.js
- schedule-paste.js
- browser_data.js
- bn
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
- build_guide_figures.py
- build_qlht_assets.py
- Đóng gói app Android
- browser_app_shell.js
- Rules
- renderSimulator
- browser_hub.js
- knowledge.js
- _timetable_columns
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
- grade-forms.js
- l
- academic_planner_recommend
- aws/build.py
- Statement
- test_student_ai.py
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
- StudioRouteTests
- ScanHeaders
- Properties
- Properties
- test_calc_parity.py
- per_student
- template.yaml
- Origins
- ReadSite
- _browser_guards
- PlannerAndThemesTests
- Api
- DefaultCacheBehavior
- WebLogs
- Fi
- academic_courses
- Logs
- AdminPassword
- CodeKey
- Domain
- MongoUri
- OriginSecret
- IndexedDB v2 New Object Stores
- _bad_numbers
- EnhancedScheduleOcrTests
- export_xlsx.py
- _Later
- CampusAndFocusTests
- RealOcrSamplesTests
- browser_advising.js
- Flashcards, Global Quick Search & Roadmap Registration
- PhoneScanTests

## God Nodes (most connected - your core abstractions)
1. `esc()` - 156 edges
2. `icon()` - 109 edges
3. `toast()` - 103 edges
4. `ortWasmThreaded()` - 87 edges
5. `renderIcons()` - 86 edges
6. `putItem()` - 79 edges
7. `getAll()` - 75 edges
8. `Js` - 72 edges
9. `_col()` - 72 edges
10. `Oa()` - 64 edges

## Surprising Connections (you probably didn't know these)
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `Quyết định cần nhớ` --references--> `ensure_catalog()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → db.py
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py
- `Quyết định cần nhớ` --references--> `measure_portal_grid()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → schedule_ocr.py

## Import Cycles
- None detected.

## Communities (224 total, 44 thin omitted)

### Community 0 - "hub.py"
Cohesion: 0.09
Nodes (23): _ai_system(), _ask_ai(), log_in_limits(), _load(), _public(), storage_ready(), working_days(), cv_delete() (+15 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.02
Nodes (113): aa(), addElements(), afterDatasetsUpdate(), ai(), an(), ao(), be(), beforeDatasetDraw() (+105 more)

### Community 2 - "cv2"
Cohesion: 0.13
Nodes (18): _blue(), _contrast(), _crop_content(), _deskew(), _downscale(), _even_light(), _find_quad(), _fit_area() (+10 more)

### Community 3 - "engines.py"
Cohesion: 0.15
Nodes (16): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _google_is_available(), google_words(), handwriting_words(), _hybrid_once() (+8 more)

### Community 4 - "Js"
Cohesion: 0.07
Nodes (5): Ae(), d(), Js, qs(), Xs()

### Community 5 - "_col"
Cohesion: 0.08
Nodes (32): advisors(), _my_lecturers(), _public_slot(), slots_list(), students_search(), _waits(), class_key(), sheet_row() (+24 more)

### Community 6 - "esc"
Cohesion: 0.11
Nodes (80): formatVnNumber(), bulkForm(), day(), lateTasks(), planBlock(), printCase(), slotsTab(), templateField() (+72 more)

### Community 7 - "api_v2.py"
Cohesion: 0.23
Nodes (14): academic_grades_calculate(), academic_grades_simulate(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts(), _d(), detect_timetable_conflicts() (+6 more)

### Community 8 - "putItem"
Cohesion: 0.10
Nodes (62): RFC-5545, buildIcsText(), downloadBlob(), exportIcsCalendar(), exportJsonBackup(), icsEscape(), icsStamp(), importJsonBackup() (+54 more)

### Community 9 - "opencv.js"
Cohesion: 0.03
Nodes (47): abort(), _abort(), addFunctionWasm(), alignUp(), allocate(), assert(), Circle(), _clock_gettime() (+39 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (14): As(), at(), Bn(), _calculateBarValuePixels(), getLabelAndValue(), initialize(), Ls(), Ns (+6 more)

### Community 11 - "ortWasmThreaded"
Cohesion: 0.07
Nodes (45): ortWasmThreaded(), ac(), $b(), bc(), cc(), db(), dc(), eb() (+37 more)

### Community 12 - "app.py"
Cohesion: 0.05
Nodes (54): api_academics(), api_advise(), api_components(), api_drl(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup() (+46 more)

### Community 13 - "va"
Cohesion: 0.06
Nodes (14): _a(), Ci(), Eo, f(), generateLabels(), gs(), ki(), oa() (+6 more)

### Community 14 - "calc-engine.js"
Cohesion: 0.17
Nodes (27): BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), courseKey(), downgradeRank(), graduationRank() (+19 more)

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
Nodes (10): data(), ensureValid(), fetchModelAndCopyToWasmMemory(), getData(), gpuBuffer(), loadModel(), logLevel(), mlTensor() (+2 more)

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "parse_computer"
Cohesion: 0.07
Nodes (25): _attach_detection(), auto_correct_universal(), _build_handwriting_payload(), _build_summary_payload(), _build_transcript_payload(), _clean_raw_name(), expand_abbr(), extract_term() (+17 more)

### Community 21 - "re"
Cohesion: 0.11
Nodes (36): _build_schedule_payload(), attach_catalog(), _blob(), _code(), _day(), _detect_exam_type(), _explode(), _extract_inline_periods_and_weeks() (+28 more)

### Community 22 - "ocr_summary.py"
Cohesion: 0.09
Nodes (17): annotate_transcript_rows(), _avg_conf(), detect_screenshot_type(), _extract_classification(), _fold_keep_punct(), _num_from(), parse_component_scores(), grab() (+9 more)

### Community 23 - "timetable.js"
Cohesion: 0.13
Nodes (65): Quyết định cần nhớ, googleCalendarLink(), currentWeekNumber(), detectConflicts(), detectExamConflictsWithTimetable(), parseNumberList(), shortDayLabel(), toMinutes() (+57 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "renderIcons"
Cohesion: 0.18
Nodes (20): match(), num(), PRESETS, renderTargets(), draw(), total(), SEND_SIDE, decodeUedRoom() (+12 more)

### Community 26 - "summarize"
Cohesion: 0.11
Nodes (28): _attempt_sort(), _bands(), _classify_drl(), component_result(), _course_key(), _d(), _downgrade(), drl_result() (+20 more)

### Community 27 - "An"
Cohesion: 0.05
Nodes (14): An, bt, dt(), fe(), Ie(), ke(), ks(), Mn() (+6 more)

### Community 28 - "no"
Cohesion: 0.05
Nodes (21): a(), buildTicks(), configure(), determineDataLimits(), Di(), eo(), Fo(), _getTimestampsForTable() (+13 more)

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.09
Nodes (22): _assign(), _best_under_cap(), _ck_for(), component_score(), cpa(), _d(), _downgrade(), _gpa_value() (+14 more)

### Community 31 - "study-hub.js"
Cohesion: 0.19
Nodes (27): setFocusLock(), acquireWakeLock(), addDaysIso(), AMBIENT_MODES, computeFocusScore(), computeStreak(), currentPhaseTotalMin(), formatClock() (+19 more)

### Community 32 - "advising.py"
Cohesion: 0.15
Nodes (13): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+5 more)

### Community 33 - "NativeBridge.java"
Cohesion: 0.07
Nodes (3): MainActivity, OnBackPressedCallback, NativeBridge

### Community 34 - "calendar_feed.py"
Cohesion: 0.08
Nodes (23): auth_url(), build_ics(), _clock(), ensure_tables(), ensure_ued_calendar(), exchange_code(), google_session(), _ics_escape() (+15 more)

### Community 35 - "android_app.js"
Cohesion: 0.21
Nodes (11): adb(), { _android }, assert, bad, { execFileSync }, fs, sh(), shot() (+3 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.13
Nodes (13): build_board(), categorize(), _clean(), extract_dates(), _fetch_wp(), _fold(), get_board(), _load() (+5 more)

### Community 37 - "_LocalMongoCollection"
Cohesion: 0.12
Nodes (5): _apply_projection(), _LocalCursor, _LocalMongoCollection, _LocalMongoDatabase, _match_filter()

### Community 38 - "options"
Cohesion: 0.10
Nodes (25): command, image, logging, restart, driver, options, logging, name (+17 more)

### Community 39 - "LocalOCR.py"
Cohesion: 0.19
Nodes (13): auto_correct_universal(), get_db_connection(), home(), no_accent_vietnamese(), parse_computer(), parse_handwriting(), perform_cloud_ocr_handwriting(), perform_local_ocr_computer() (+5 more)

### Community 40 - "phat-hanh"
Cohesion: 0.17
Nodes (12): GH_REPO, GH_TOKEN, SHA, TAG, phat-hanh, permissions, contents, env (+4 more)

### Community 41 - "OcrQueue"
Cohesion: 0.15
Nodes (4): _mean(), OcrQueue, _trim_memory(), QueueTests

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
Cohesion: 0.10
Nodes (46): semesterOfCodes(), weekStartFits(), mountImageEditor(), draw(), getTransformedCanvas(), shrinkForUpload(), CannotScanHere, canScanHere() (+38 more)

### Community 46 - "package.json"
Cohesion: 0.11
Nodes (20): dependencies, @capacitor/android@^9.0.0, @capacitor/core@^9.0.0, @capacitor/local-notifications@^9.0.0, description, devDependencies, @capacitor/cli@^9.0.0, engines (+12 more)

### Community 48 - "Properties"
Cohesion: 0.11
Nodes (20): DeletionPolicy, Properties, Type, UpdateReplacePolicy, AvailabilityZone, CidrBlock, EnableDnsHostnames, Encrypted (+12 more)

### Community 49 - "Resources"
Cohesion: 0.12
Nodes (18): Type, Properties, Type, Properties, Type, InternetGatewayId, Roles, VpcId (+10 more)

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
Cohesion: 0.12
Nodes (9): Advising, student(), Base, CaseTests, ConductTests, DataTests, DirectoryTests, TicketTests (+1 more)

### Community 54 - "test_schedule_parse.py"
Cohesion: 0.26
Nodes (7): draw_exam(), draw_timetable(), ExamParseTests, _font(), TimetableImageTests, TimetableParseTests, word()

### Community 55 - "Properties"
Cohesion: 0.12
Nodes (17): Properties, Type, ResourceLocations, ResourceTypes, Schedules, TargetTags, Description, ExecutionRoleArn (+9 more)

### Community 56 - "risk-engine.js"
Cohesion: 0.18
Nodes (20): assessRisk(), cohortYear(), courseId(), CUM_WARN, dismissalCheck(), fmt(), gpaToStaySafe(), graduationChecklist() (+12 more)

### Community 57 - "renderCreditPlanner"
Cohesion: 0.25
Nodes (19): creditLimits(), loadLevel(), matchProgram(), nextTerm(), plain(), termNumber(), yearOf(), clone() (+11 more)

### Community 58 - "crop.js"
Cohesion: 0.35
Nodes (16): bindOnce(), clamp(), close(), exportJpeg(), fitScale(), onDown(), onMove(), onUp() (+8 more)

### Community 60 - "l"
Cohesion: 0.08
Nodes (23): bo, _calculateBarIndexPixels(), De(), Do(), _getRuler(), _getStackCount(), _getStackIndex(), _getStacks() (+15 more)

### Community 61 - "Properties"
Cohesion: 0.09
Nodes (22): DeviceName, Ebs, Encrypted, VolumeSize, VolumeType, HttpPutResponseHopLimit, HttpTokens, BlockDeviceMappings (+14 more)

### Community 62 - "rapid_words"
Cohesion: 0.20
Nodes (5): _get_rapid(), rapid_words(), _release_ocr_memory(), _load_font(), OcrQaSuiteTests

### Community 63 - "assistant-brain.js"
Cohesion: 0.10
Nodes (34): allCourses(), ask(), classLine(), COMMON, dayIn(), daysTo(), detect(), examLine() (+26 more)

### Community 64 - "portfolio.js"
Cohesion: 0.09
Nodes (59): getProfile(), context, GROUPS, load(), renderAssistant(), answer(), askAi(), drawTickets() (+51 more)

### Community 65 - "hub_auth.py"
Cohesion: 0.10
Nodes (17): handler(), accounts_list(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password(), current() (+9 more)

### Community 66 - "mongo"
Cohesion: 0.15
Nodes (13): ulimits, MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart (+5 more)

### Community 67 - "Properties"
Cohesion: 0.18
Nodes (17): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+9 more)

### Community 68 - "_client_id"
Cohesion: 0.57
Nodes (8): _attach_cid(), _bucket(), _client_id(), _register_crud(), _create(), _delete(), _list(), _update()

### Community 69 - "_strftime"
Cohesion: 0.11
Nodes (23): __addDays(), __arraySum(), ccall(), convertReturnValue(), demangle(), __embind_register_std_string(), getCFunc(), intArrayFromString() (+15 more)

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "transcript-import.js"
Cohesion: 0.18
Nodes (24): isConditionCourse(), letterFromScore10(), pointsFromLetter(), resolvePoints(), COLUMNS, findHeader(), NAMES, norm() (+16 more)

### Community 74 - "test_hub_risk.py"
Cohesion: 0.09
Nodes (10): assess(), course(), js(), ParityTests, RiskTests, SwitchTests, PortalGradePage, PortalSchedulePage (+2 more)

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

### Community 80 - "make.py"
Cohesion: 0.21
Nodes (11): make(), catalog(), cells(), exam(), letter(), main(), monitor_photo(), page() (+3 more)

### Community 81 - ".register"
Cohesion: 0.26
Nodes (6): hb(), mb(), b(), ce(), de, he()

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

### Community 94 - "hybrid_words"
Cohesion: 0.17
Nodes (6): hybrid_words(), _merge_word_lists(), _needs_second_pass(), _prepare_image(), preprocess_image(), tesseract_full_text()

### Community 96 - "v"
Cohesion: 0.13
Nodes (21): a(), Aa(), ab(), Ba(), bb(), cb(), Ia(), lb() (+13 more)

### Community 97 - "on"
Cohesion: 0.22
Nodes (9): origin, on, pull_request, push, workflow_dispatch, description, required, branches (+1 more)

### Community 98 - "with"
Cohesion: 0.12
Nodes (17): with, api-level, arch, cache, disable-animations, distribution, emulator-options, java-version (+9 more)

### Community 100 - "healthcheck"
Cohesion: 0.50
Nodes (8): healthcheck, interval, retries, start_period, test, timeout, healthcheck, healthcheck

### Community 102 - "roadmap.py"
Cohesion: 0.13
Nodes (14): is_pe_or_defense(), build_roadmap(), _completion(), course_in_progress(), course_passed(), _khoa(), _letter(), list_programs() (+6 more)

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
Cohesion: 0.06
Nodes (40): personal_backup(), all_subjects(), _build_course_index(), by_code(), _catalog(), clean_course_name(), clear_lookup_cache(), _codes() (+32 more)

### Community 112 - "app.py"
Cohesion: 0.25
Nodes (7): excludeFiles, maxDuration, memory, framework, functions, app.py, headers

### Community 113 - "android_app.sh"
Cohesion: 0.40
Nodes (4): ADMIN_PASSWORD, BASE, OUT, android_app.sh script

### Community 114 - "UED Student Hub"
Cohesion: 0.06
Nodes (31): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Nối API mã sinh viên, Student Hub trên AWS, Sức chịu tải, Giới hạn cần biết, Student Hub trên AWS, chạy ở địa chỉ phụ (+23 more)

### Community 115 - "template.yml"
Cohesion: 0.17
Nodes (11): AWSTemplateFormatVersion, Conditions, HasAlarm, InLocalZone, Description, Description, Value, Value (+3 more)

### Community 116 - "Address"
Cohesion: 0.33
Nodes (6): DependsOn, Properties, Type, Domain, NetworkBorderGroup, Address

### Community 117 - "os"
Cohesion: 0.04
Nodes (22): files(), main(), _load_recent(), _save_recent(), main(), DirectoryDown, enabled(), _fetch() (+14 more)

### Community 118 - "test_scan_quality.py"
Cohesion: 0.22
Nodes (3): test_huge_png_is_refused(), test_misread_code_is_fixed_only_when_name_agrees(), test_missing_credit_is_not_taken_from_the_mark()

### Community 119 - "Structured Backend APIs (`api_v2.py` + `app.py`)"
Cohesion: 0.33
Nodes (6): Academic APIs, API Contracts & Technical Risks, OCR APIs (shared queue + rate limit), Schedule, Exam, Reminder & Export APIs, Structured Backend APIs (`api_v2.py` + `app.py`), Technical Risks & Mitigations

### Community 120 - "Parameters"
Cohesion: 0.06
Nodes (33): Default, Description, Type, Default, Description, Type, AllowedPattern, Description (+25 more)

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
Cohesion: 0.35
Nodes (11): PERIODS, dayOf(), DAYS, exam(), headerOf(), numbersIn(), pastedRows(), readSchedule() (+3 more)

### Community 125 - "browser_data.js"
Cohesion: 0.29
Nodes (12): assert, at(), backup(), { chromium }, db(), errors, go(), open() (+4 more)

### Community 126 - "bn"
Cohesion: 0.12
Nodes (6): bn, dn(), pn(), un(), xn(), Ye()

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
Cohesion: 0.18
Nodes (23): classList(), identity, renderConduct(), calculate(), evidence(), finalBox(), reviewBox(), save() (+15 more)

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

### Community 141 - "build_guide_figures.py"
Cohesion: 0.47
Nodes (11): browser(), crops(), font(), main(), save(), step_computer(), step_login(), step_menu() (+3 more)

### Community 142 - "build_qlht_assets.py"
Cohesion: 0.37
Nodes (11): badge(), crop_mark(), example_card(), font(), formula_card(), highlight_menu(), main(), redact_menu() (+3 more)

### Community 143 - "Đóng gói app Android"
Cohesion: 0.67
Nodes (3): Dựng APK, Phần mã của máy, Đóng gói app Android

### Community 144 - "browser_app_shell.js"
Cohesion: 0.22
Nodes (7): assert, { chromium }, fs, http, ORIGIN, path, TYPES

### Community 146 - "Rules"
Cohesion: 0.17
Nodes (12): Rules, LifecycleConfiguration, PublicAccessBlockConfiguration, BlockPublicAcls, BlockPublicPolicy, IgnorePublicAcls, RestrictPublicBuckets, ExpirationInDays (+4 more)

### Community 156 - "renderSimulator"
Cohesion: 0.44
Nodes (9): dec(), renderSimulator(), exam(), improvement(), paint(), result(), single(), target() (+1 more)

### Community 157 - "browser_hub.js"
Cohesion: 0.15
Nodes (8): assert, { chromium }, errors, fs, activate(), api, call(), crypto

### Community 158 - "knowledge.js"
Cohesion: 0.33
Nodes (5): CRISIS, grams(), STOP, STOP_VN, SYN

### Community 159 - "_timetable_columns"
Cohesion: 0.33
Nodes (4): _separators(), _timetable_columns(), fit(), peak()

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
Cohesion: 0.11
Nodes (57): advisor_nudge(), case_plan(), cases_bulk(), slots_book(), slots_create(), slots_delete(), student_profile(), ask() (+49 more)

### Community 168 - "makeClassHandle"
Cohesion: 0.29
Nodes (8): downcastPointer(), getBasestPointer(), getInheritedInstance(), makeClassHandle(), RegisteredPointer_fromWireType(), makeDefaultHandle(), throwInternalError(), onComplete()

### Community 170 - "wa"
Cohesion: 0.20
Nodes (10): J(), Ka(), kc(), La(), Na(), wa(), a(), wb() (+2 more)

### Community 171 - "grade-forms.js"
Cohesion: 0.17
Nodes (29): exportGradesExcel(), termOrder(), blank(), checkGrades(), combineParts(), compareWithPortal(), markOf(), optionsOf() (+21 more)

### Community 172 - "l"
Cohesion: 0.10
Nodes (12): Fn(), getMaxOverflow(), Gn(), jn, l(), $n, parseArrayData(), parseObjectData() (+4 more)

### Community 173 - "academic_planner_recommend"
Cohesion: 0.16
Nodes (8): academic_planner_recommend(), _credit_limits(), _load_status(), _term_of(), Bản đồ tệp, Các bước công việc, Quyền, Student Hub: ba vai trò và máy chủ

### Community 175 - "Statement"
Cohesion: 0.22
Nodes (11): Statement, Version, Statement, AssumeRolePolicyDocument, ManagedPolicyArns, Properties, Action, Condition (+3 more)

### Community 176 - "test_student_ai.py"
Cohesion: 0.15
Nodes (6): AssistantBrainTests, chat(), GradeInsightTests, grades(), KnowledgeTests, named()

### Community 177 - "limits_config.py"
Cohesion: 0.20
Nodes (3): client_key(), _device(), LimitTests

### Community 179 - "hd"
Cohesion: 0.67
Nodes (3): dd(), hd(), jd()

### Community 181 - "_run_ocr_file"
Cohesion: 0.17
Nodes (11): _run_ocr_file(), Core God Nodes (Graphify AST), PhotoPrepareError, prepare_exif_image(), prepare_phone_image(), _camera_photo(), _mobile_screenshot(), PhoneOcrTests (+3 more)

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

### Community 192 - "ScanHeaders"
Cohesion: 0.25
Nodes (8): Items, ResponseHeadersPolicyConfig, ScanHeaders, CustomHeadersConfig, Name, Condition, Properties, Type

### Community 193 - "Properties"
Cohesion: 0.25
Nodes (8): Condition, Properties, Type, Action, FunctionName, Principal, SourceArn, InvokeWeb

### Community 194 - "Properties"
Cohesion: 0.40
Nodes (5): Properties, Type, AllocationId, InstanceId, AddressLink

### Community 195 - "test_calc_parity.py"
Cohesion: 0.22
Nodes (6): _by_hand(), CalcParityTests, _random_transcript(), _run_js_calc(), _run_js_many(), _to_py_courses()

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

### Community 205 - "Fi"
Cohesion: 0.40
Nodes (3): Bi(), Fi(), zi()

### Community 206 - "academic_courses"
Cohesion: 0.50
Nodes (3): academic_courses(), _term_hints(), load_plans()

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

### Community 213 - "IndexedDB v2 New Object Stores"
Cohesion: 0.50
Nodes (4): IndexedDB v2 New Object Stores, OCR Benchmark & Student Feature Expansion, Real-Image OCR Benchmark (Before vs After), Single-Pass `/api/ocr/auto` Flow

### Community 216 - "export_xlsx.py"
Cohesion: 0.22
Nodes (7): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), XlsxTests

### Community 225 - "browser_advising.js"
Cohesion: 0.14
Nodes (10): assert, { chromium }, enter(), errors, fs, PHONE, WIDE, enter() (+2 more)

## Knowledge Gaps
- **4 isolated node(s):** `ADMIN_PASSWORD`, `BASE`, `OUT`, `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1274 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Quyết định cần nhớ` connect `timetable.js` to `putItem`, `re`, `renderOcrCenter`, `db.py`, `_col`, `academic_planner_recommend`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Are the 24 inferred relationships involving `ortWasmThreaded()` (e.g. with `ab()` and `bb()`) actually correct?**
  _`ortWasmThreaded()` has 24 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADMIN_PASSWORD`, `BASE`, `OUT` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hub.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09041835357624832 - nodes in this community are weakly interconnected._
- **Why does `IndexedDB v2 New Object Stores` connect `IndexedDB v2 New Object Stores` to `calc-engine.js`, `parse_computer`, `_run_ocr_file`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.020943832449340404 - nodes in this community are weakly interconnected._
- **Why does `courseKey()` connect `calc-engine.js` to `assistant-brain.js`, `transcript-import.js`, `grade-forms.js`, `IndexedDB v2 New Object Stores`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._