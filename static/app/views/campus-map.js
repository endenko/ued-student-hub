/**
 * UED Calculate — Interactive Campus Map & Room Finder (`#campus`)
 * Offline-first SVG campus layout (459 Tôn Đức Thắng) + optional OpenStreetMap embed
 * + instant UED room-code decoder + personal room notes (IndexedDB v3 `room_notes`).
 */
import { deleteItem, getAll, putItem } from '../db.js';
import {
    UED_ADDRESS, UED_BUILDINGS, UED_COORDS,
    decodeUedRoom, googleMapsUedUrl, osmEmbedUrl, searchBuildings,
} from '../ued-campus.js';
import { esc, icon, renderIcons, toast } from '../ui.js';

export async function renderCampusMap(container, navigate, params = {}) {
    const state = {
        view: 'svg', // svg | osm
        query: params.room || '',
        selectedBuildingId: null,
        activeRoomKey: params.room ? String(params.room).trim().toLowerCase() : '',
    };

    if (params.room) {
        const dec = decodeUedRoom(params.room);
        if (dec.buildingId) state.selectedBuildingId = dec.buildingId;
    }

    async function paint() {
        const [classes, exams, roomNotes] = await Promise.all([
            getAll('timetables'),
            getAll('examinations'),
            getAll('room_notes'),
        ]);

        const noteMap = new Map(roomNotes.map((n) => [n.roomKey, n]));

        // Collect unique user rooms from saved timetable & exams
        const myRoomsMap = new Map();
        const addRoom = (raw, kind, label) => {
            const clean = String(raw || '').trim();
            if (!clean) return;
            const key = clean.toLowerCase();
            if (!myRoomsMap.has(key)) {
                myRoomsMap.set(key, { key, raw: clean, decoded: decodeUedRoom(clean), count: 0, labels: [] });
            }
            const entry = myRoomsMap.get(key);
            entry.count += 1;
            if (label && entry.labels.length < 3 && !entry.labels.includes(label)) {
                entry.labels.push(`${kind}: ${label}`);
            }
        };
        classes.forEach((c) => addRoom(c.classroom, 'Học', c.courseName));
        exams.forEach((e) => addRoom(e.classroom, 'Thi', e.courseName));
        const myRooms = Array.from(myRoomsMap.values());

        const decodedQuery = state.query.trim() ? decodeUedRoom(state.query.trim()) : null;
        const activeBuildingId = state.selectedBuildingId || decodedQuery?.buildingId || 'A';
        const activeBuilding = UED_BUILDINGS.find((b) => b.id === activeBuildingId) || UED_BUILDINGS[1];

        const activeNoteKey = decodedQuery && decodedQuery.raw
            ? decodedQuery.raw.toLowerCase()
            : '';
        const existingNote = activeNoteKey ? noteMap.get(activeNoteKey) : null;

        // Find student classes/exams located in the active building
        const bClasses = classes.filter((c) => decodeUedRoom(c.classroom).buildingId === activeBuilding.id);
        const bExams = exams.filter((e) => decodeUedRoom(e.classroom).buildingId === activeBuilding.id);
        const filteredBuildings = searchBuildings(state.query && !decodedQuery?.floor ? state.query : '');

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">${esc(UED_ADDRESS)} · ${UED_COORDS.lat}, ${UED_COORDS.lng}</div>
                        <h1 class="hero-title">Bản đồ &amp; Phòng học UED</h1>
                    </div>
                    <a class="hero-pill-btn" href="${esc(googleMapsUedUrl(state.query))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">
                        ${icon('navigation')} Chỉ đường Google Maps
                    </a>
                </div>
                <div class="row" style="margin-top:12px;gap:8px;flex-wrap:nowrap;">
                    <input class="input" id="campusRoomInput" value="${esc(state.query)}"
                        placeholder="Nhập mã phòng: A5-206, B3-102, D5-404, TC-207, Thư viện..."
                        style="background:#FFFFFF;color:#182230;border:none;flex:1;" />
                    ${state.query ? `<button class="btn btn-yellow btn-sm" id="btnClearCampus">Xóa</button>` : ''}
                </div>
            </section>
            <details class="card" style="margin:12px 0 16px">
                <summary style="cursor:pointer;font-weight:700">Sơ đồ phòng và lối vào · C3 và Nhà Khuê Văn (A5)</summary>
                <p class="small muted">Trung tâm Tin học UED · Sơ đồ ngày 23/02/2025. Dùng để tìm vị trí phòng. Số phòng thi và lối đi có thể thay đổi theo đợt.</p>
                <a target="_blank" rel="noopener" href="/static/ued-rooms.png"><img loading="lazy" src="/static/ued-rooms.png" alt="Sơ đồ nhà C3, tầng 1 nhà A5 và lối vào khu vực thi" style="width:100%;max-width:880px;display:block;margin:auto"></a>
                <a href="https://ttth.ued.udn.vn/vi/news/tin-hoat-dong/thong-bao-danh-sach-thi-va-lich-thi-chinh-thuc-ky-thi-cap-chung-chi-udcnttcb-khoa-thi-ngay-23-02-2025-153.html?download=1&amp;id=3" rel="noopener" target="_blank">Xem bản gốc của trường</a>
            </details>

            ${decodedQuery ? `
                <section class="card" style="margin-bottom:16px;border:2px solid ${decodedQuery.matched ? 'var(--blue)' : 'var(--orange)'};">
                    <div class="row-between" style="margin-bottom:6px;">
                        <div class="row" style="gap:8px;">
                            <span class="quick-icon ${decodedQuery.isOnline ? 'green' : (decodedQuery.matched ? 'yellow' : 'orange')}">${icon(decodedQuery.isOnline ? 'wifi' : 'map-pin')}</span>
                            <div>
                                <div class="fw-800" style="font-size:16px;">${esc(decodedQuery.normalized || decodedQuery.raw)}</div>
                                <div class="small" style="color:var(--accent-text);font-weight:700;">${esc(decodedQuery.summary)}</div>
                            </div>
                        </div>
                        <div class="row" style="gap:6px;">
                            ${decodedQuery.floor ? `<span class="badge badge-blue tabular">Tầng ${decodedQuery.floor}</span>` : ''}
                            ${decodedQuery.roomNo ? `<span class="badge badge-yellow tabular">Phòng ${esc(decodedQuery.roomNo)}</span>` : ''}
                        </div>
                    </div>
                    ${decodedQuery.hint ? `<div class="small muted" style="margin-bottom:10px;">${icon('compass')} ${esc(decodedQuery.hint)}</div>` : ''}
                    <form id="roomNoteForm" class="row" style="gap:8px;align-items:center;padding-top:10px;border-top:1px solid var(--border);">
                        <input class="input" id="roomNoteInput" value="${esc(existingNote?.note || '')}" placeholder="Ghi chú riêng cho phòng ${esc(decodedQuery.raw)} (vd: cầu thang phải, ổ cắm cuối lớp...)" style="flex:1;" />
                        <button type="submit" class="btn btn-primary btn-sm">${icon('save')} Lưu ghi chú</button>
                        ${existingNote ? `<button type="button" class="btn btn-outline btn-sm" id="btnDelRoomNote">Xóa</button>` : ''}
                    </form>
                </section>
            ` : ''}

            ${myRooms.length ? `
                <section class="card" style="margin-bottom:16px;">
                    <div class="card-title"><span>Phòng học &amp; Phòng thi của bạn (${myRooms.length})</span><span class="xs muted">Chạm để định vị nhanh</span></div>
                    <div class="row" style="gap:8px;">
                        ${myRooms.map((r) => `
                            <button type="button" class="room-chip ${state.query.trim().toLowerCase() === r.key ? 'active' : ''}" data-pick-room="${esc(r.raw)}" title="${esc(r.labels.join(' | '))}">
                                <strong class="tabular">${esc(r.raw)}</strong>
                                <span class="xs muted">${r.decoded.buildingCode ? esc(r.decoded.buildingCode) : '?'}${r.decoded.floor ? ` · T${r.decoded.floor}` : ''}</span>
                                ${noteMap.has(r.key) ? `<span class="badge badge-yellow" style="padding:1px 5px;font-size:9px;">Ghi chú</span>` : ''}
                            </button>
                        `).join('')}
                    </div>
                </section>
            ` : ''}

            <div class="row-between" style="margin-bottom:12px;">
                <div class="fw-800" style="font-size:15px;">Bản đồ khuôn viên UED</div>
                <div class="segmented">
                    <button class="seg-btn ${state.view === 'svg' ? 'active' : ''}" data-cview="svg">${icon('map')} Sơ đồ ngoại tuyến</button>
                    <button class="seg-btn ${state.view === 'osm' ? 'active' : ''}" data-cview="osm">${icon('globe')} OpenStreetMap</button>
                </div>
            </div>

            <div class="grid grid-2" style="align-items:start;margin-bottom:18px;">
                <div class="card" style="padding:12px;">
                    ${state.view === 'svg' ? `
                        <div class="real-map">
                            <img src="/static/campus.webp" alt="Sơ đồ UED, 459 Tôn Đức Thắng" width="587" height="522">
                            ${[['A',51,55],['B',70,58],['C',37,46],['DORM',28,38],['LIB',41,33],['SPORT',51,39],['GATE',42,72]].map(([id,x,y]) =>
                                `<button class="map-pin ${activeBuildingId===id?'lit':''}" style="left:${x}%;top:${y}%" data-bldg="${id}" aria-label="Khu ${id}"></button>`).join('')}
                        </div>
                        <a class="btn btn-outline btn-sm" href="/static/campus.webp" target="_blank" rel="noopener">Xem ảnh gốc</a> · Chạm điểm sáng để xem khu vực.
                    ` : (navigator.onLine ? `
                        <iframe title="Bản đồ OpenStreetMap UED Đà Nẵng" src="${esc(osmEmbedUrl())}"
                            style="width:100%;height:380px;border:0;border-radius:14px;" loading="lazy"></iframe>
                        <div class="row-between xs muted" style="margin-top:8px;">
                            <span>OpenStreetMap · 16.06165, 108.15912</span>
                            <a href="${esc(googleMapsUedUrl())}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:700;">Mở Google Maps ↗</a>
                        </div>
                    ` : `
                        <div class="empty-state" style="padding:36px 16px;">
                            <div class="empty-icon">${icon('wifi-off')}</div>
                            <h4>Đang ngoại tuyến</h4>
                            <p>OpenStreetMap cần kết nối mạng. Hãy chuyển về <strong>Sơ đồ ngoại tuyến</strong> để xem khuôn viên UED mọi lúc.</p>
                            <button class="btn btn-primary btn-sm" id="btnBackSvg">Về sơ đồ ngoại tuyến</button>
                        </div>
                    `)}
                </div>

                <!-- Selected Building Detail Card -->
                <div class="card stack">
                    <div class="row-between">
                        <div class="row" style="gap:10px;">
                            <span class="badge" style="background:${activeBuilding.map.color};color:${activeBuilding.map.textColor};font-size:13px;padding:6px 11px;">${esc(activeBuilding.code)}</span>
                            <div>
                                <div class="fw-800" style="font-size:16px;">${esc(activeBuilding.name)}</div>
                                <div class="xs muted">${esc(activeBuilding.alias)}</div>
                            </div>
                        </div>
                        ${activeBuilding.floors ? `<span class="badge badge-blue">${esc(activeBuilding.floors)}</span>` : ''}
                    </div>
                    <p class="small" style="margin:0;">${esc(activeBuilding.description)}</p>
                    <div class="ok-strip" style="background:var(--blue-light);color:var(--accent-text);">
                        ${icon('footprints')}
                        <span>${esc(activeBuilding.walkingTip)}</span>
                    </div>

                    ${(bClasses.length || bExams.length) ? `
                        <div style="border-top:1px solid var(--border);padding-top:10px;">
                            <div class="xs fw-800 muted" style="margin-bottom:6px;">LỊCH CỦA BẠN TẠI KHU ${esc(activeBuilding.code)}</div>
                            <div class="stack" style="gap:6px;">
                                ${bClasses.map((c) => `
                                    <div class="row-between xs" style="background:var(--muted);padding:7px 10px;border-radius:10px;">
                                        <span><strong>${esc(c.courseName)}</strong></span>
                                        <span class="tabular fw-700">${esc(c.classroom || '—')} · ${esc(c.startTime || '')}</span>
                                    </div>
                                `).join('')}
                                ${bExams.map((e) => `
                                    <div class="row-between xs" style="background:var(--orange-soft);padding:7px 10px;border-radius:10px;">
                                        <span><strong>Thi: ${esc(e.courseName)}</strong></span>
                                        <span class="tabular fw-700">${esc(e.classroom || '—')} · ${esc(e.examDate || '')}</span>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : `<div class="xs muted">Chưa có buổi học hay kỳ thi nào của bạn được ghi nhận tại khu này.</div>`}
                </div>
            </div>

            <!-- Directory -->
            <section>
                <div class="fw-800" style="margin-bottom:10px;font-size:15px;">Danh bạ các khu nhà &amp; công trình UED (${filteredBuildings.length})</div>
                <div class="grid grid-3" style="gap:12px;">
                    ${filteredBuildings.map((b) => `
                        <button type="button" class="kpi-card" data-bldg="${esc(b.id)}" style="text-align:left;border:${b.id === activeBuilding.id ? '2px solid var(--blue)' : '1px solid var(--border)'};">
                            <div class="row" style="gap:8px;margin-bottom:4px;">
                                <span class="badge" style="background:${b.map.color};color:${b.map.textColor};">${esc(b.code)}</span>
                                <strong style="font-size:13.5px;">${esc(b.name)}</strong>
                            </div>
                            <div class="xs muted" style="margin-bottom:4px;">${esc(b.alias)}</div>
                            <div class="xs" style="color:var(--text-2);">${esc(b.category)}</div>
                        </button>
                    `).join('')}
                </div>
            </section>
        `;
        renderIcons(container);

        const inp = container.querySelector('#campusRoomInput');
        let searchTimer = null;
        if (inp) {
            inp.addEventListener('input', () => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    state.query = inp.value;
                    const dec = decodeUedRoom(state.query);
                    state.selectedBuildingId = dec.buildingId || null;
                    paint().then(() => {
                        const nextInp = container.querySelector('#campusRoomInput');
                        if (nextInp) {
                            nextInp.focus();
                            const len = nextInp.value.length;
                            nextInp.setSelectionRange(len, len);
                        }
                    });
                }, 260);
            });
        }
        const btnClear = container.querySelector('#btnClearCampus');
        if (btnClear) {
            btnClear.onclick = () => {
                state.query = '';
                state.selectedBuildingId = null;
                paint();
            };
        }

        container.querySelectorAll('[data-pick-room]').forEach((btn) => {
            btn.onclick = () => {
                state.query = btn.dataset.pickRoom;
                state.selectedBuildingId = decodeUedRoom(state.query).buildingId || null;
                paint();
            };
        });

        container.querySelectorAll('[data-cview]').forEach((btn) => {
            btn.onclick = () => {
                state.view = btn.dataset.cview;
                paint();
            };
        });

        const btnBackSvg = container.querySelector('#btnBackSvg');
        if (btnBackSvg) btnBackSvg.onclick = () => { state.view = 'svg'; paint(); };

        container.querySelectorAll('[data-bldg]').forEach((el) => {
            el.onclick = () => {
                state.selectedBuildingId = el.dataset.bldg;
                paint();
            };
        });

        const noteForm = container.querySelector('#roomNoteForm');
        if (noteForm && decodedQuery && activeNoteKey) {
            noteForm.onsubmit = async (ev) => {
                ev.preventDefault();
                const val = container.querySelector('#roomNoteInput').value.trim();
                if (!val) return;
                await putItem('room_notes', {
                    roomKey: activeNoteKey,
                    rawRoom: decodedQuery.raw,
                    buildingId: decodedQuery.buildingId || '',
                    note: val,
                    updatedAt: new Date().toISOString(),
                });
                toast(`Đã lưu ghi chú cho phòng ${decodedQuery.raw}!`, 'success');
                paint();
            };
        }
        const delNote = container.querySelector('#btnDelRoomNote');
        if (delNote && activeNoteKey) {
            delNote.onclick = async () => {
                await deleteItem('room_notes', activeNoteKey);
                toast('Đã xóa ghi chú phòng.', 'success');
                paint();
            };
        }
    }

    paint();
}
