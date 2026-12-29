# Graph Report - ued-student-hub  (2026-12-29)

## Corpus Check
- 220 files · ~316,203 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 39 file(s) not represented in the graph (top: (none) 10, .xml 10, .onnx 5)

## Summary
- 4296 nodes · 11153 edges · 234 communities (186 shown, 48 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 378 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `676ec700`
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
- a
- re
- _run_ocr_file
- timetable.js
- studio.js
- icon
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
- LocalOCR.py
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
- l
- Properties
- rapid_words
- assistant-brain.js
- portfolio.js
- hub_auth.py
- mongo
- Properties
- test_scan_quality.py
- _strftime
- round1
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
- 00-Index.md
- academics-ui.js
- En
- _body
- proxy
- SecurityGroupIngress
- grade-ocr
- jobs
- theme.js
- test_student_plan.py
- s
- Eo
- v
- on
- with
- ApiV2Tests
- healthcheck
- session.js
- parse_plan
- schedule-ui.js
- _this
- browser_workflow.js
- GunicornQueueTests
- Alarm
- Test Report & Deployment
- semester_options
- db.py
- OcrRouteTests
- app.py
- MainActivity.java
- UED Student Hub
- template.yml
- Address
- os
- risk-engine.js
- Structured Backend APIs (`api_v2.py` + `app.py`)
- SecretName
- Zone
- createWasm
- sw.js
- bt
- unittest
- bn
- DistributionConfig
- DataVolumeGb
- Properties
- conduct.js
- u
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
- test_mongodb_migration.py
- browser_hub.js
- browser_plan.js
- .notifyPlugins
- browser_scan_fallback.js
- callRuntimeCallbacks
- install.sh
- ref_node_fs
- worker.js
- backup.sh
- browser_scan.js
- HubError
- makeClassHandle
- VpcId
- wa
- grade-forms.js
- jn
- Quyết định cần nhớ
- Cs
- Statement
- .buildOrUpdateControllers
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
- Ebs
- ScanHeaders
- Properties
- test_calc_parity.py
- build_ued_courses.py
- template.yaml
- Origins
- ReadSite
- _timetable_columns
- test_planner_and_themes.py
- Api
- DefaultCacheBehavior
- WebLogs
- Outputs
- Qs
- Logs
- AdminPassword
- CodeKey
- Domain
- MongoUri
- OriginSecret
- IndexedDB v2 New Object Stores
- student_directory.py
- serverless/build.py
- export_xlsx.py
- AlarmEmail
- BorderGroup
- Domain
- Parameters
- InstanceType
- RepoRef
- RepoUrl
- RealOcrSamplesTests
- browser_advising.js
- solve
- RoleTests
- PhoneScanTests
- log_in_limits
- StudioRouteTests
- _ocr_switch

## God Nodes (most connected - your core abstractions)
1. `esc()` - 155 edges
2. `icon()` - 109 edges
3. `toast()` - 103 edges
4. `ortWasmThreaded()` - 87 edges
5. `renderIcons()` - 86 edges
6. `putItem()` - 77 edges
7. `_col()` - 72 edges
8. `Js` - 72 edges
9. `getAll()` - 72 edges
10. `Oa()` - 64 edges

## Surprising Connections (you probably didn't know these)
- `1. UED Campus Map & Room Decoder (`static/app/ued-campus.js`)` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/07-Focus-Lock-and-UED-Campus-Map.md → static/app/ued-campus.js
- `New Capabilities` --references--> `decodeUedRoom()`  [INFERRED]
  docs/obsidian/08-Flashcards-Quick-Search-and-Registration.md → static/app/ued-campus.js
- `Quyết định cần nhớ` --references--> `students_import()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → hub_people.py
- `Quyết định cần nhớ` --references--> `ensure_catalog()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → db.py
- `Quyết định cần nhớ` --references--> `measure_portal_grid()`  [INFERRED]
  docs/obsidian/11-Student-Hub-Roles-and-Server.md → schedule_ocr.py

## Import Cycles
- None detected.

## Communities (234 total, 48 thin omitted)

### Community 0 - "hub.py"
Cohesion: 0.07
Nodes (27): handler(), _ai_system(), _certifier(), _hub_error(), _load(), _private(), _public(), storage_ready() (+19 more)

### Community 1 - "chart.umd.min.js"
Cohesion: 0.02
Nodes (101): addElements(), ai(), an(), ao(), at(), be(), beforeDatasetDraw(), beforeDatasetsDraw() (+93 more)

### Community 2 - "cv2"
Cohesion: 0.12
Nodes (19): _blue(), _contrast(), _crop_content(), _deskew(), _downscale(), _even_light(), _find_quad(), _fit_area() (+11 more)

### Community 3 - "engines.py"
Cohesion: 0.09
Nodes (23): computer_words(), engine_status(), _get_hybrid(), _get_paddle_ocr(), _google_is_available(), google_words(), handwriting_words(), _hybrid_once() (+15 more)

### Community 4 - "Js"
Cohesion: 0.07
Nodes (6): Ae(), d(), Ie(), Js, qs(), Xs()

### Community 5 - "_col"
Cohesion: 0.11
Nodes (30): advisors(), _my_lecturers(), slots_list(), students_search(), class_key(), require(), conduct_summary(), sheet_row() (+22 more)

### Community 6 - "esc"
Cohesion: 0.11
Nodes (79): bulkForm(), day(), lateTasks(), planBlock(), printCase(), slotsTab(), templateField(), TEMPLATES (+71 more)

### Community 7 - "api_v2.py"
Cohesion: 0.06
Nodes (43): academic_courses(), academic_grades_calculate(), academic_grades_simulate(), academic_planner_recommend(), academic_roadmap(), academic_semesters(), api_calendar_ics_export(), api_timetable_conflicts() (+35 more)

### Community 8 - "putItem"
Cohesion: 0.14
Nodes (37): RFC-5545, buildIcsText(), downloadBlob(), exportGradesExcel(), exportIcsCalendar(), exportJsonBackup(), icsEscape(), icsStamp() (+29 more)

### Community 9 - "opencv.js"
Cohesion: 0.03
Nodes (47): abort(), _abort(), addFunctionWasm(), alignUp(), allocate(), assert(), Circle(), _clock_gettime() (+39 more)

### Community 10 - "Ns"
Cohesion: 0.06
Nodes (11): As(), Bn(), _calculateBarValuePixels(), initialize(), Ls(), Ns, g(), Rs() (+3 more)

### Community 11 - "ortWasmThreaded"
Cohesion: 0.07
Nodes (45): ortWasmThreaded(), ac(), $b(), bc(), cc(), db(), dc(), eb() (+37 more)

### Community 12 - "app.py"
Cohesion: 0.05
Nodes (54): api_academics(), api_advise(), api_components(), api_drl(), api_export_xlsx(), api_faculties(), api_gpa_series(), api_lookup() (+46 more)

### Community 13 - "va"
Cohesion: 0.09
Nodes (10): _a(), f(), generateLabels(), ki(), Oi(), Si(), start(), va (+2 more)

### Community 14 - "calc-engine.js"
Cohesion: 0.15
Nodes (36): BANDS_1473, BANDS_1586, bandsForRule(), calculateAcademicStats(), classifyGpa(), downgradeRank(), graduationRank(), nearestLetter() (+28 more)

### Community 15 - "readLatin1String"
Cohesion: 0.12
Nodes (34): craftInvokerFunction(), __embind_finalize_value_array(), __embind_finalize_value_object(), __embind_register_class(), __embind_register_class_class_function(), unboundTypesHandler(), __embind_register_class_constructor(), __embind_register_class_function() (+26 more)

### Community 16 - "Zt"
Cohesion: 0.09
Nodes (15): Bt(), Ft(), Gt(), It(), jt(), kt(), mt(), qt() (+7 more)

### Community 17 - "browser_roles.js"
Cohesion: 0.14
Nodes (11): assert, { chromium }, enter(), errors, FIRST, fs, LAST, noSideScroll() (+3 more)

### Community 18 - "ort.wasm.min.js"
Cohesion: 0.07
Nodes (10): data(), ensureValid(), fetchModelAndCopyToWasmMemory(), getData(), gpuBuffer(), loadModel(), logLevel(), mlTensor() (+2 more)

### Community 19 - "boards.js"
Cohesion: 0.15
Nodes (41): addPicked(), badge(), bestReachable(), bind(), blank(), closeEditor(), collectKeys(), cpa() (+33 more)

### Community 20 - "a"
Cohesion: 0.05
Nodes (34): a(), aa(), afterDatasetsUpdate(), buildTicks(), ca(), determineDataLimits(), Di(), Do() (+26 more)

### Community 21 - "re"
Cohesion: 0.10
Nodes (37): _build_schedule_payload(), _hoc_ky_header(), attach_catalog(), _blob(), _code(), _day(), _detect_exam_type(), _explode() (+29 more)

### Community 22 - "_run_ocr_file"
Cohesion: 0.09
Nodes (15): _attach_detection(), _build_summary_payload(), annotate_transcript_rows(), _avg_conf(), detect_screenshot_type(), _extract_classification(), _fold_keep_punct(), _num_from() (+7 more)

### Community 23 - "timetable.js"
Cohesion: 0.16
Nodes (42): currentWeekNumber(), detectConflicts(), detectExamConflictsWithTimetable(), shortDayLabel(), toMinutes(), vnDayFromDate(), weekdayLabel(), addDays() (+34 more)

### Community 24 - "studio.js"
Cohesion: 0.13
Nodes (33): addClass(), addExam(), addProfile(), applyProfile(), applyTheme(), courseLine(), deleteProfile(), emptySchedule() (+25 more)

### Community 25 - "icon"
Cohesion: 0.19
Nodes (34): googleCalendarLink(), deleteItem(), nudge(), SEND_SIDE, decodeUedRoom(), foldText(), getBuilding(), googleMapsUedUrl() (+26 more)

### Community 26 - "summarize"
Cohesion: 0.20
Nodes (19): _attempt_sort(), _bands(), _course_key(), _d(), _downgrade(), hang_tot_nghiep(), hoc_luc(), _merge_summer_warnings() (+11 more)

### Community 28 - "no"
Cohesion: 0.07
Nodes (13): Bo(), buildLookupTable(), configure(), eo(), et(), Fo(), _getTimestampsForTable(), getValueForPixel() (+5 more)

### Community 29 - "script.js"
Cohesion: 0.11
Nodes (23): addManualSubject(), beginScanFile(), calculateStats(), canDecodeImage(), clearAllData(), confirmOCR(), downscale(), escapeHtml() (+15 more)

### Community 30 - "solver.py"
Cohesion: 0.16
Nodes (16): letter_from_score10(), round1(), _assign(), _best_under_cap(), _ck_for(), component_score(), cpa(), _d() (+8 more)

### Community 31 - "study-hub.js"
Cohesion: 0.13
Nodes (43): getAll(), getCurrentSemester(), putItem(), uid(), semesterShortLabel(), setFocusLock(), renderCatalog(), addCourseModal() (+35 more)

### Community 32 - "advising.py"
Cohesion: 0.14
Nodes (13): _cpa(), _credits(), _credits_at_four(), _groups(), retake_suggestions(), scholarship_report(), _tier_for(), warning_report() (+5 more)

### Community 34 - "calendar_feed.py"
Cohesion: 0.17
Nodes (20): auth_url(), build_ics(), _clock(), ensure_tables(), ensure_ued_calendar(), exchange_code(), google_session(), _ics_escape() (+12 more)

### Community 35 - "_run_ocr_file"
Cohesion: 0.08
Nodes (23): auto_correct_universal(), _build_handwriting_payload(), _build_transcript_payload(), _clean_raw_name(), expand_abbr(), extract_term(), _fold_line(), _grades_from_tail() (+15 more)

### Community 36 - "newsfeed.py"
Cohesion: 0.12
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

### Community 40 - "renderCreditPlanner"
Cohesion: 0.25
Nodes (19): creditLimits(), loadLevel(), matchProgram(), nextTerm(), plain(), termNumber(), yearOf(), clone() (+11 more)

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
Cohesion: 0.10
Nodes (43): mountImageEditor(), draw(), getTransformedCanvas(), shrinkForUpload(), CannotScanHere, canScanHere(), pixels(), readerSaved() (+35 more)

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

### Community 53 - ".ok"
Cohesion: 0.12
Nodes (9): Advising, student(), Base, CaseTests, ConductTests, DataTests, DirectoryTests, TicketTests (+1 more)

### Community 55 - "Properties"
Cohesion: 0.12
Nodes (17): Properties, Type, ResourceLocations, ResourceTypes, Schedules, TargetTags, Description, ExecutionRoleArn (+9 more)

### Community 57 - "cpa_outlook"
Cohesion: 0.16
Nodes (7): cpa_outlook(), consider(), walk(), _credits_afford(), _credits_until(), retake_downgrade_note(), OutlookTests

### Community 58 - "crop.js"
Cohesion: 0.35
Nodes (16): bindOnce(), clamp(), close(), exportJpeg(), fitScale(), onDown(), onMove(), onUp() (+8 more)

### Community 60 - "l"
Cohesion: 0.11
Nodes (19): _calculateBarIndexPixels(), Fn(), getLabelAndValue(), getMaxOverflow(), _getRuler(), _getStackCount(), _getStackIndex(), _getStacks() (+11 more)

### Community 61 - "Properties"
Cohesion: 0.12
Nodes (16): HttpPutResponseHopLimit, HttpTokens, IamInstanceProfile, ImageId, InstanceType, MetadataOptions, SecurityGroupIds, UserData (+8 more)

### Community 62 - "rapid_words"
Cohesion: 0.10
Nodes (12): _get_rapid(), rapid_words(), _release_ocr_memory(), _load_font(), OcrQaSuiteTests, draw_exam(), draw_timetable(), ExamParseTests (+4 more)

### Community 63 - "assistant-brain.js"
Cohesion: 0.10
Nodes (36): courseKey(), allCourses(), ask(), classLine(), COMMON, dayIn(), daysTo(), detect() (+28 more)

### Community 64 - "portfolio.js"
Cohesion: 0.09
Nodes (45): push(), refreshAlerts(), context, GROUPS, load(), renderAssistant(), answer(), askAi() (+37 more)

### Community 65 - "hub_auth.py"
Cohesion: 0.15
Nodes (21): accounts_create(), accounts_list(), accounts_update(), auth_login(), auth_logout(), auth_me(), auth_password(), check_password() (+13 more)

### Community 66 - "mongo"
Cohesion: 0.15
Nodes (13): ulimits, MONGO_INITDB_ROOT_PASSWORD, MONGO_INITDB_ROOT_USERNAME, command, environment, image, profiles, restart (+5 more)

### Community 67 - "Properties"
Cohesion: 0.24
Nodes (14): Name, Value, AlarmActions, AlarmDescription, ComparisonOperator, Dimensions, EvaluationPeriods, MetricName (+6 more)

### Community 68 - "test_scan_quality.py"
Cohesion: 0.20
Nodes (4): test_dropped_letters_in_semester_label(), test_huge_png_is_refused(), test_misread_code_is_fixed_only_when_name_agrees(), test_missing_credit_is_not_taken_from_the_mark()

### Community 69 - "_strftime"
Cohesion: 0.11
Nodes (23): __addDays(), __arraySum(), ccall(), convertReturnValue(), demangle(), __embind_register_std_string(), getCFunc(), intArrayFromString() (+15 more)

### Community 70 - "round1"
Cohesion: 0.21
Nodes (6): _classify_drl(), component_result(), drl_result(), ComponentTests, DrlTests, LetterTests

### Community 71 - "prepare"
Cohesion: 0.17
Nodes (13): context, dockerfile, mongo, condition, required, build, command, depends_on (+5 more)

### Community 72 - "user-data.sh"
Cohesion: 0.31
Nodes (12): docker_ready(), ensure_swap(), fetch_app(), install_docker(), install_python_packages(), os_id(), python_bin(), user-data.sh script (+4 more)

### Community 73 - "transcript-import.js"
Cohesion: 0.14
Nodes (30): letterFromScore10(), PERIODS, roundHalfUp1(), dayOf(), DAYS, exam(), headerOf(), numbersIn() (+22 more)

### Community 74 - "test_hub_risk.py"
Cohesion: 0.08
Nodes (14): assess(), course(), js(), ParityTests, RiskTests, SwitchTests, TargetTests, AssistantBrainTests (+6 more)

### Community 75 - "ocr"
Cohesion: 0.17
Nodes (13): depends_on, prepare, redis, command, cpu_shares, cpus, depends_on, image (+5 more)

### Community 76 - "steps"
Cohesion: 0.23
Nodes (12): steps, OCR_LIGHT, UED_ORIGIN, VERSION_CODE, steps, env, if, name (+4 more)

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
Cohesion: 0.22
Nodes (6): concurrency, cancel-in-progress, group, name, permissions, contents

### Community 83 - "Properties"
Cohesion: 0.18
Nodes (11): DependsOn, Properties, Type, DestinationCidrBlock, GatewayId, RouteTableId, SubnetId, DefaultRoute (+3 more)

### Community 85 - "academics-ui.js"
Cohesion: 0.38
Nodes (10): escape(), fmt(), loadNews(), partEditor(), payload(), refreshAcademics(), renderNews(), renderSummary() (+2 more)

### Community 87 - "_body"
Cohesion: 0.14
Nodes (28): advisor_nudge(), cases_bulk(), audit(), _approve(), conduct_approve_many(), conduct_decide(), conduct_open(), read_discipline() (+20 more)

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

### Community 93 - "test_student_plan.py"
Cohesion: 0.17
Nodes (5): agenda(), AgendaTests, js(), lesson(), StudyPathTests

### Community 94 - "s"
Cohesion: 0.11
Nodes (13): bo, De(), H(), ii(), js(), label(), mo(), ne() (+5 more)

### Community 95 - "Eo"
Cohesion: 0.12
Nodes (5): Bi(), Ci(), Eo, Fi(), zi()

### Community 96 - "v"
Cohesion: 0.13
Nodes (21): a(), Aa(), ab(), Ba(), bb(), cb(), Ia(), lb() (+13 more)

### Community 97 - "on"
Cohesion: 0.22
Nodes (9): origin, on, pull_request, push, workflow_dispatch, description, required, branches (+1 more)

### Community 98 - "with"
Cohesion: 0.22
Nodes (9): with, cache, distribution, java-version, name, node-version, path, python-version (+1 more)

### Community 100 - "healthcheck"
Cohesion: 0.50
Nodes (8): healthcheck, interval, retries, start_period, test, timeout, healthcheck, healthcheck

### Community 101 - "session.js"
Cohesion: 0.21
Nodes (21): getSettings(), accountPage(), changePassword(), logout(), renderLogin(), ROLES, applyRole(), homeOf() (+13 more)

### Community 102 - "parse_plan"
Cohesion: 0.27
Nodes (6): _code(), is_pe_or_defense(), parse_plan(), _semester_number(), PlanParseTests, word()

### Community 103 - "schedule-ui.js"
Cohesion: 0.36
Nodes (4): esc(), paintReview(), poll(), scan()

### Community 105 - "browser_workflow.js"
Cohesion: 0.17
Nodes (7): assert, { chromium }, enter(), errors, fs, PHONE, WIDE

### Community 107 - "Alarm"
Cohesion: 0.29
Nodes (7): Condition, Properties, Type, Subscription, Alarm, Endpoint, Protocol

### Community 108 - "Test Report & Deployment"
Cohesion: 0.29
Nodes (7): Automated Backend & OCR Suite (`pytest`), Browser E2E Verification (Playwright Headless Edge), Deployment, Knowledge Graph, Local & Live Production (`https://uedcalculate.vercel.app`), Test Report & Deployment, Visual Polish Fixes Applied After Screenshot Review

### Community 109 - "semester_options"
Cohesion: 0.23
Nodes (5): _plan_from_choice(), semester_options(), walk(), NameTests, SemesterOptionTests

### Community 110 - "db.py"
Cohesion: 0.07
Nodes (38): personal_backup(), all_subjects(), _build_course_index(), by_code(), _catalog(), clean_course_name(), clear_lookup_cache(), _codes() (+30 more)

### Community 112 - "app.py"
Cohesion: 0.25
Nodes (7): excludeFiles, maxDuration, memory, framework, functions, app.py, headers

### Community 114 - "UED Student Hub"
Cohesion: 0.06
Nodes (31): Chọn MongoDB, Các bước, Cập nhật và khôi phục, Nối API mã sinh viên, Student Hub trên AWS, Sức chịu tải, Giới hạn cần biết, Student Hub trên AWS, chạy ở địa chỉ phụ (+23 more)

### Community 115 - "template.yml"
Cohesion: 0.33
Nodes (5): AWSTemplateFormatVersion, Conditions, HasAlarm, InLocalZone, Description

### Community 116 - "Address"
Cohesion: 0.33
Nodes (6): DependsOn, Properties, Type, Domain, NetworkBorderGroup, Address

### Community 117 - "os"
Cohesion: 0.08
Nodes (12): main(), main(), scan(), score(), CampusAndFocusTests, _rss_kb(), test_every_cell_is_read(), _catalog() (+4 more)

### Community 118 - "risk-engine.js"
Cohesion: 0.19
Nodes (20): ruleForCohort(), assessRisk(), cohortYear(), courseId(), dismissalCheck(), fmt(), gpaToStaySafe(), graduationChecklist() (+12 more)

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

### Community 125 - "unittest"
Cohesion: 0.10
Nodes (6): client_key(), _device(), sign_in(), LimitTests, FakeApi, LookupTests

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
Nodes (33): classList(), identity, renderConduct(), calculate(), evidence(), finalBox(), reviewBox(), save() (+25 more)

### Community 131 - "u"
Cohesion: 0.27
Nodes (3): dt(), u(), vn()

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

### Community 157 - "browser_hub.js"
Cohesion: 0.15
Nodes (8): assert, { chromium }, errors, fs, activate(), api, call(), crypto

### Community 158 - "browser_plan.js"
Cohesion: 0.20
Nodes (7): html, origin, assert, { chromium }, errors, fs, SCALE

### Community 159 - ".notifyPlugins"
Cohesion: 0.24
Nodes (3): ke(), wn(), ze()

### Community 160 - "browser_scan_fallback.js"
Cohesion: 0.25
Nodes (5): assert, { chromium }, fs, index, path

### Community 161 - "callRuntimeCallbacks"
Cohesion: 0.31
Nodes (9): addOnPostRun(), addOnPreRun(), callRuntimeCallbacks(), initRuntime(), postRun(), preMain(), preRun(), run() (+1 more)

### Community 162 - "install.sh"
Cohesion: 0.83
Nodes (3): main(), install.sh script, up()

### Community 163 - "ref_node_fs"
Cohesion: 0.29
Nodes (5): assert, { chromium }, errors, fs, SCALE

### Community 164 - "worker.js"
Cohesion: 0.31
Nodes (8): BUNDLED, load(), PARTS, prepare(), queue, say(), startOpenCv(), TOTAL

### Community 166 - "browser_scan.js"
Cohesion: 0.14
Nodes (9): assert, { chromium }, fs, path, truth, { chromium }, fs, path (+1 more)

### Community 167 - "HubError"
Cohesion: 0.15
Nodes (21): case_plan(), _public_slot(), slots_book(), slots_create(), slots_delete(), student_profile(), _waits(), ask() (+13 more)

### Community 168 - "makeClassHandle"
Cohesion: 0.29
Nodes (8): downcastPointer(), getBasestPointer(), getInheritedInstance(), makeClassHandle(), RegisteredPointer_fromWireType(), makeDefaultHandle(), throwInternalError(), onComplete()

### Community 169 - "VpcId"
Cohesion: 0.25
Nodes (8): Properties, Type, InternetGatewayId, VpcId, GatewayAttachment, Routes, Properties, Type

### Community 170 - "wa"
Cohesion: 0.20
Nodes (10): J(), Ka(), kc(), La(), Na(), wa(), a(), wb() (+2 more)

### Community 171 - "grade-forms.js"
Cohesion: 0.16
Nodes (30): formatVnNumber(), termOrder(), blank(), checkGrades(), combineParts(), groups(), optionsOf(), scholarship() (+22 more)

### Community 173 - "Quyết định cần nhớ"
Cohesion: 0.33
Nodes (4): Các bước công việc, Quyết định cần nhớ, Quyền, Student Hub: ba vai trò và máy chủ

### Community 175 - "Statement"
Cohesion: 0.22
Nodes (11): Statement, Version, Statement, AssumeRolePolicyDocument, ManagedPolicyArns, Properties, Action, Condition (+3 more)

### Community 179 - "hd"
Cohesion: 0.67
Nodes (3): dd(), hd(), jd()

### Community 181 - "_run_ocr_file"
Cohesion: 0.20
Nodes (10): _run_ocr_file(), Core God Nodes (Graphify AST), PhotoPrepareError, prepare_exif_image(), prepare_phone_image(), _mobile_screenshot(), PhoneOcrTests, _read() (+2 more)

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

### Community 191 - "Ebs"
Cohesion: 0.33
Nodes (6): DeviceName, Ebs, Encrypted, VolumeSize, VolumeType, BlockDeviceMappings

### Community 192 - "ScanHeaders"
Cohesion: 0.25
Nodes (8): Items, ResponseHeadersPolicyConfig, ScanHeaders, CustomHeadersConfig, Name, Condition, Properties, Type

### Community 193 - "Properties"
Cohesion: 0.25
Nodes (8): Condition, Properties, Type, Action, FunctionName, Principal, SourceArn, InvokeWeb

### Community 195 - "test_calc_parity.py"
Cohesion: 0.39
Nodes (3): CalcParityTests, _run_js_calc(), _to_py_courses()

### Community 196 - "build_ued_courses.py"
Cohesion: 0.39
Nodes (4): clean_name(), main(), parse_page(), strip()

### Community 197 - "template.yaml"
Cohesion: 0.29
Nodes (6): AWSTemplateFormatVersion, Conditions, HasCode, HasDomain, HasLogs, Description

### Community 198 - "Origins"
Cohesion: 0.29
Nodes (7): Origins, CustomOriginConfig, DomainName, Id, OriginAccessControlId, OriginCustomHeaders, S3OriginConfig

### Community 199 - "ReadSite"
Cohesion: 0.29
Nodes (7): Version, Bucket, PolicyDocument, Condition, Properties, Type, ReadSite

### Community 200 - "_timetable_columns"
Cohesion: 0.33
Nodes (4): _separators(), _timetable_columns(), fit(), peak()

### Community 202 - "Api"
Cohesion: 0.33
Nodes (6): Condition, Properties, Type, Name, ProtocolType, Api

### Community 203 - "DefaultCacheBehavior"
Cohesion: 0.33
Nodes (6): AllowedMethods, CachePolicyId, OriginRequestPolicyId, TargetOriginId, ViewerProtocolPolicy, DefaultCacheBehavior

### Community 204 - "WebLogs"
Cohesion: 0.33
Nodes (6): LogGroupName, RetentionInDays, WebLogs, Condition, Properties, Type

### Community 205 - "Outputs"
Cohesion: 0.33
Nodes (6): Description, Value, Value, Outputs, ElasticIP, InstanceId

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

### Community 214 - "student_directory.py"
Cohesion: 0.16
Nodes (6): DirectoryDown, _fetch(), lookup(), _NoRedirect, _pick(), student_key()

### Community 215 - "serverless/build.py"
Cohesion: 0.22
Nodes (3): build(), files(), main()

### Community 216 - "export_xlsx.py"
Cohesion: 0.21
Nodes (7): build_xlsx(), _cell(), _col(), grade_sheets(), _sheet_name(), _sheet_xml(), XlsxTests

### Community 217 - "AlarmEmail"
Cohesion: 0.50
Nodes (4): Default, Description, Type, AlarmEmail

### Community 218 - "BorderGroup"
Cohesion: 0.50
Nodes (4): Default, Description, Type, BorderGroup

### Community 219 - "Domain"
Cohesion: 0.50
Nodes (4): AllowedPattern, Description, Type, Domain

### Community 220 - "Parameters"
Cohesion: 0.50
Nodes (4): Default, Type, Parameters, Image

### Community 221 - "InstanceType"
Cohesion: 0.50
Nodes (4): Default, Description, Type, InstanceType

### Community 222 - "RepoRef"
Cohesion: 0.50
Nodes (4): RepoRef, AllowedPattern, Default, Type

### Community 223 - "RepoUrl"
Cohesion: 0.50
Nodes (4): RepoUrl, AllowedPattern, Default, Type

### Community 225 - "browser_advising.js"
Cohesion: 0.17
Nodes (8): assert, { chromium }, enter(), errors, fs, PHONE, WIDE, signIn()

### Community 226 - "solve"
Cohesion: 0.24
Nodes (3): solve(), ComponentTests, SolveTests

## Knowledge Gaps
- **1 isolated node(s):** `RFC-5545`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1228 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **48 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Quyết định cần nhớ` connect `Quyết định cần nhớ` to `re`, `timetable.js`, `_body`, `db.py`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Are the 24 inferred relationships involving `ortWasmThreaded()` (e.g. with `ab()` and `bb()`) actually correct?**
  _`ortWasmThreaded()` has 24 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-5545` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hub.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07215686274509804 - nodes in this community are weakly interconnected._
- **Why does `localIso()` connect `timetable.js` to `putItem`, `icon`, `portfolio.js`, `conduct.js`, `Quyết định cần nhớ`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Should `chart.umd.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.022252680803031524 - nodes in this community are weakly interconnected._
- **Why does `IndexedDB v2 New Object Stores` connect `IndexedDB v2 New Object Stores` to `_run_ocr_file`, `assistant-brain.js`, `_run_ocr_file`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._