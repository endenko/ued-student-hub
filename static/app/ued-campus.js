/**
 * UED Campus Intelligence & Room Decoder (Offline-first)
 * Trường Đại học Sư phạm – Đại học Đà Nẵng (UED)
 * 459 Tôn Đức Thắng, P. Hòa Khánh Nam, Q. Liên Chiểu, TP. Đà Nẵng
 * Coordinates: 16.06165, 108.15912
 *
 * Pure ES module (no DOM dependency) so both Browser views and Node tests can import it.
 */

export const UED_ADDRESS = '459 Tôn Đức Thắng, P. Hòa Khánh Nam, Q. Liên Chiểu, TP. Đà Nẵng';
export const UED_COORDS = { lat: 16.06165, lng: 108.15912 };

export const UED_BUILDINGS = [
    {
        id: 'GATE',
        code: 'CỔNG',
        name: 'Cổng chính 459 Tôn Đức Thắng',
        alias: 'Khu vực vào trường & Bãi xe SV',
        category: 'Cổng & Dịch vụ',
        floors: null,
        description: 'Mặt tiền đường Tôn Đức Thắng, trục chính dẫn vào sân trường, chốt bảo vệ và bãi gửi xe sinh viên.',
        walkingTip: 'Từ cổng chính đi thẳng trục cây xanh để tới Khu A, Khu B và Thư viện.',
        keywords: ['cong chinh', 'bai xe', '459 ton duc thang', 'bao ve'],
        map: { x: 310, y: 392, w: 180, h: 42, color: '#FFE45C', textColor: '#182230' },
    },
    {
        id: 'A',
        code: 'A',
        name: 'Khu nhà A (A1–A5)',
        alias: 'Nhà Khuê Văn & Hội trường A5',
        category: 'Giảng đường & Hội trường',
        floors: '1–5 tầng',
        description: 'Hệ thống giảng đường lý thuyết lớn, Hội trường A5, phòng hội đồng và một số phòng học máy tính.',
        walkingTip: 'Từ cổng chính đi thẳng khoảng 80–120m, rẽ trái sang dãy trung tâm Khu A (nhà A5 nằm nổi bật).',
        keywords: ['khu a', 'a1', 'a2', 'a3', 'a4', 'a5', 'khue van', 'hoi truong a5', 'phong hoi dong'],
        map: { x: 75, y: 245, w: 205, h: 108, color: '#2455D6', textColor: '#FFFFFF' },
    },
    {
        id: 'B',
        code: 'B',
        name: 'Khu nhà B (B1–B3)',
        alias: 'Giảng đường & Khối Hành chính',
        category: 'Hành chính & Giảng đường',
        floors: '1–4 tầng',
        description: 'Các phòng giảng đường, văn phòng bộ môn và khối phòng ban phục vụ sinh viên (Phòng Đào tạo, CTSV…).',
        walkingTip: 'Từ cổng chính đi thẳng rẽ phải sang khối nhà B1–B3.',
        keywords: ['khu b', 'b1', 'b2', 'b3', 'dao tao', 'ctsv', 'cong tac sinh vien', 'hanh chinh', 'mot cua', 'tai vu'],
        map: { x: 520, y: 245, w: 205, h: 108, color: '#2F68DB', textColor: '#FFFFFF' },
    },
    {
        id: 'C',
        code: 'C',
        name: 'Khu nhà C (C1–C3)',
        alias: 'Tòa nhà Khai Trí & Giảng đường Khai Tâm',
        category: 'Giảng đường & Thí nghiệm',
        floors: '1–5 tầng',
        description: 'Giảng đường quy mô lớn và hệ thống gần 30 phòng thí nghiệm/thực hành Lý – Hóa – Sinh – Nông nghiệp & Môi trường.',
        walkingTip: 'Đi tiếp qua sân trung tâm Khu A về phía Tây–Bắc khuôn viên để đến Khu C và khu thí nghiệm.',
        keywords: ['khu c', 'c1', 'c2', 'c3', 'khai tri', 'khai tam', 'thi nghiem', 'ly', 'hoa', 'sinh'],
        map: { x: 75, y: 112, w: 205, h: 105, color: '#16A085', textColor: '#182230' },
    },
    {
        id: 'D',
        code: 'D',
        name: 'Khu nhà D (D3 / D5 / D9)',
        alias: 'Tòa nhà Đoàn Kết · Sắc Màu · Cân Bằng',
        category: 'Giảng đường chuyên ngành',
        floors: '1–5 tầng',
        description: 'Khu giảng đường các học phần đại cương, ngoại ngữ, lý luận chính trị và phòng học bộ môn.',
        walkingTip: 'Nằm ở trục giữa và phía Đông khuôn viên; các phòng ký hiệu D3/D5/D9-xxx.',
        keywords: ['khu d', 'd3', 'd5', 'd9', 'doan ket', 'sac mau', 'can bang', 'ngoai ngu'],
        map: { x: 520, y: 112, w: 205, h: 105, color: '#7C3AED', textColor: '#FFFFFF' },
    },
    {
        id: 'LIB',
        code: 'TV',
        name: 'Thư viện & Trung tâm Học liệu',
        alias: 'Không gian tự học & tra cứu số',
        category: 'Thư viện & Tự học',
        floors: 'Nhiều tầng',
        description: 'Giáo trình, sách chuyên khảo, không gian đọc yên tĩnh, máy tính tra cứu tài liệu điện tử và học thuật.',
        walkingTip: 'Nằm ngay trục trung tâm giữa Khu A–B và C–D — rất thuận tiện ngồi tự học giữa các ca.',
        keywords: ['thu vien', 'hoc lieu', 'tu hoc', 'doc sach', 'library', 'tv'],
        map: { x: 315, y: 195, w: 170, h: 86, color: '#E89B35', textColor: '#182230' },
    },
    {
        id: 'TC',
        code: 'TC',
        name: 'Khu Thực hành Tin học (TC)',
        alias: 'Trung tâm Thí nghiệm & Không gian Sáng tạo',
        category: 'Phòng máy & Thực hành',
        floors: '1–3 tầng',
        description: 'Cụm phòng máy tính thực hành (ký hiệu TC-xxx) và không gian sáng tạo, câu lạc bộ công nghệ.',
        walkingTip: 'Di chuyển qua Thư viện hướng về phía Bắc sân trường để tới khu phòng máy TC.',
        keywords: ['tc', 'tin hoc', 'thuc hanh', 'phong may', 'sang tao', 'lab'],
        map: { x: 315, y: 92, w: 170, h: 78, color: '#0EA5E9', textColor: '#182230' },
    },
    {
        id: 'SPORT',
        code: 'TDTT',
        name: 'Nhà tập TDTT & Sân thể chất',
        alias: 'Sân A · Sân B · Sân bóng · Pickleball',
        category: 'Thể chất & GDQP',
        floors: 'Khu ngoài trời',
        description: 'Nhà thi đấu đa năng, sân bóng đá, sân Pickleball, sân tập GDTC và GDQP-AN.',
        walkingTip: 'Đi về phía Đông–Bắc phía sau dãy D và nhà thi đấu đa năng.',
        keywords: ['san a', 'san b', 'san bong', 'tdtt', 'the duc', 'the chat', 'gdqp', 'pickleball', 'nha tap', 'nha thi dau'],
        map: { x: 520, y: 20, w: 205, h: 68, color: '#14B8A6', textColor: '#182230' },
    },
    {
        id: 'DORM',
        code: 'KTX',
        name: 'Ký túc xá & Căn tin SV',
        alias: 'Nội trú · Nghỉ trưa · Ăn uống',
        category: 'Đời sống sinh viên',
        floors: 'Khu nội trú',
        description: 'Khu vực ký túc xá sinh viên, căn tin và không gian nghỉ giữa giờ học.',
        walkingTip: 'Đi theo lối phía Tây–Bắc phía sau Khu C.',
        keywords: ['ky tuc xa', 'ktx', 'can tin', 'an trua', 'noi tru'],
        map: { x: 75, y: 20, w: 205, h: 68, color: '#64748B', textColor: '#FFFFFF' },
    },
];

function foldText(str) {
    return String(str || '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function getBuilding(id) {
    return UED_BUILDINGS.find((b) => b.id === id) || null;
}

/**
 * Decode a UED room string into building, floor, room number and walking tip.
 * Strictly avoids fabricating floor numbers for unrecognized patterns.
 */
export function decodeUedRoom(rawRoom) {
    const raw = String(rawRoom || '').trim();
    const folded = foldText(raw);
    if (!raw) {
        return {
            raw: '',
            normalized: '',
            buildingId: null,
            buildingCode: '',
            buildingName: '',
            alias: '',
            floor: null,
            roomNo: null,
            summary: 'Chưa có thông tin phòng học',
            hint: '',
            isOnline: false,
            matched: false,
        };
    }

    if (/(^|\b)(online|truc tuyen|zoom|ms teams|teams|meet)(\b|$)/.test(folded)) {
        return {
            raw,
            normalized: 'Online',
            buildingId: null,
            buildingCode: 'ONLINE',
            buildingName: 'Học trực tuyến (Online)',
            alias: 'Zoom / MS Teams / LMS',
            floor: null,
            roomNo: null,
            summary: 'Học trực tuyến · Không cần di chuyển tới phòng',
            hint: 'Kiểm tra đường dẫn lớp học trên LMS UED trước giờ học 10 phút.',
            isOnline: true,
            matched: true,
        };
    }

    // Pattern 1: Structured code like A5-206, B3.102, D5 404, TC-207, C2-301
    const codeMatch = raw.toUpperCase().match(/\b(TC|A[1-5]?|B[1-5]?|C[1-5]?|D[1-9]?)\s*[-.\s]\s*(\d{3})\b/);
    if (codeMatch) {
        const bCode = codeMatch[1];
        const digits = codeMatch[2];
        const floorNum = parseInt(digits[0], 10);
        const roomNo = digits.slice(1);
        const rootId = bCode === 'TC' ? 'TC' : bCode[0];
        const b = getBuilding(rootId);
        const displayName = bCode === 'TC'
            ? 'Khu Thực hành Tin học (TC)'
            : `Khu ${bCode}${b && bCode === 'A5' ? ' (Nhà Khuê Văn)' : ''}`;
        return {
            raw,
            normalized: `${bCode}-${digits}`,
            buildingId: b?.id || rootId,
            buildingCode: bCode,
            buildingName: b?.name || displayName,
            alias: b?.alias || '',
            floor: floorNum >= 1 && floorNum <= 9 ? floorNum : null,
            roomNo,
            summary: `${displayName}${floorNum >= 1 ? ` · Tầng ${floorNum}` : ''} · Phòng ${roomNo}`,
            hint: b?.walkingTip || '',
            isOnline: false,
            matched: Boolean(b),
        };
    }

    // Pattern 2: Hội trường A5 / Hội trường
    if (folded.includes('hoi truong')) {
        const b = getBuilding('A');
        return {
            raw,
            normalized: raw,
            buildingId: 'A',
            buildingCode: 'A5',
            buildingName: b.name,
            alias: b.alias,
            floor: null,
            roomNo: null,
            summary: 'Hội trường tại Khu A (A5 · Nhà Khuê Văn)',
            hint: b.walkingTip,
            isOnline: false,
            matched: true,
        };
    }

    // Pattern 3: Sports / fields (Sân A, Sân B, Nhà tập TDTT)
    if (/\bsan\s+[a-z0-9]\b/.test(folded) || folded.includes('tdtt') || folded.includes('the duc') || folded.includes('nha tap')) {
        const b = getBuilding('SPORT');
        return {
            raw,
            normalized: raw,
            buildingId: 'SPORT',
            buildingCode: 'TDTT',
            buildingName: b.name,
            alias: b.alias,
            floor: null,
            roomNo: null,
            summary: `${b.name} · ${raw}`,
            hint: b.walkingTip,
            isOnline: false,
            matched: true,
        };
    }

    // Pattern 4: Keyword match against buildings directory
    for (const b of UED_BUILDINGS) {
        if (b.keywords.some((kw) => folded.includes(kw)) || foldText(b.name).includes(folded) || foldText(b.code) === folded) {
            return {
                raw,
                normalized: raw,
                buildingId: b.id,
                buildingCode: b.code,
                buildingName: b.name,
                alias: b.alias,
                floor: null,
                roomNo: null,
                summary: `${b.name} (${b.alias})`,
                hint: b.walkingTip,
                isOnline: false,
                matched: true,
            };
        }
    }

    return {
        raw,
        normalized: raw,
        buildingId: null,
        buildingCode: '',
        buildingName: '',
        alias: '',
        floor: null,
        roomNo: null,
        summary: `Phòng: ${raw} (chưa xác định khu nhà)`,
        hint: 'Xem sơ đồ khuôn viên UED bên dưới hoặc thêm ghi chú riêng để dễ nhớ vị trí phòng này.',
        isOnline: false,
        matched: false,
    };
}

export function searchBuildings(query) {
    const q = foldText(query);
    if (!q) return UED_BUILDINGS;
    return UED_BUILDINGS.filter((b) =>
        foldText(b.name).includes(q)
        || foldText(b.alias).includes(q)
        || foldText(b.code).includes(q)
        || foldText(b.description).includes(q)
        || b.keywords.some((k) => k.includes(q))
    );
}

export function googleMapsUedUrl(extraQuery = '') {
    const q = extraQuery
        ? `Truong Dai hoc Su pham Da Nang ${extraQuery}`
        : `${UED_COORDS.lat},${UED_COORDS.lng}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function osmEmbedUrl() {
    const dLat = 0.0032;
    const dLng = 0.0045;
    const bbox = [
        (UED_COORDS.lng - dLng).toFixed(5),
        (UED_COORDS.lat - dLat).toFixed(5),
        (UED_COORDS.lng + dLng).toFixed(5),
        (UED_COORDS.lat + dLat).toFixed(5),
    ].join('%2C');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${UED_COORDS.lat}%2C${UED_COORDS.lng}`;
}
