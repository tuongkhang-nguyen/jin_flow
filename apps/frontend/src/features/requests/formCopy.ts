import type { Deadline, FieldKind, StepMode, TimeUnit } from "./forms";

export const formCopy = {
    empty: "Không ghi",
    requiredError: (label: string, kind: FieldKind) =>
        kind === "CHOICE"
            ? `Chọn ${label.toLowerCase()}.`
            : `Nhập ${label.toLowerCase()}.`,
    dateError: "Nhập ngày hợp lệ theo dạng ngày/tháng/năm.",
    periodError: "Nhập đủ ngày bắt đầu và ngày kết thúc.",
    orderError: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    lengthError: "Thời gian không được quá 366 ngày.",
    numberError: "Nhập số từ 0, tối đa 2 chữ số thập phân. Ví dụ: 4,5.",
    moneyError: "Nhập số tiền bằng đồng, không có phần lẻ. Ví dụ: 1.500.000.",
    noRows: "Nhập ít nhất một dòng.",
    rowError: (row: number, error: string) =>
        `Dòng ${row}: ${error.charAt(0).toLowerCase()}${error.slice(1)}`,
    tooMuch: "Số tiền vượt quá 1.000.000.000.000 đồng.",
    cell: (column: string, row: number) => `${column}, dòng ${row}`,
    row: (row: number) => `Dòng ${row}`,
    addRow: "Thêm dòng",
    removeRow: (row: number) => `Xóa dòng ${row}`,
    rows: (count: number, total?: string) =>
        `${count} dòng${total ? `, tổng ${total}` : ""}`,
    total: (column: string) => `Tổng ${column.toLowerCase()}`,
    totalOf: (column: string, table: string) =>
        `Tổng ${column.toLowerCase()} của ${table.toLowerCase()}`,
    draftError: "Nhập ít nhất một ô để lưu nháp.",
    from: "Từ ngày",
    to: "Đến ngày",
    choose: "Chọn",
    unit: (unit: string) => `Tính bằng ${unit}.`,
    money: "Tính bằng đồng.",
    privacy: "Không ghi thông tin sức khỏe hoặc riêng tư.",
    whenAtLeast: (label: string, value: string) =>
        `Khi ${label.toLowerCase()} từ ${value} trở lên`,
    whenChoice: (label: string, options: string) =>
        `Khi ${label.toLowerCase()} là ${options}`,
    manager: (level: number) =>
        level === 1 ? "Quản lý trực tiếp" : `Quản lý cấp ${level}`,
    departmentHead: "Trưởng phòng ban",
    modes: {
        ALL: "Cần tất cả đồng ý",
        ANY: "Một người đồng ý là đủ",
    } satisfies Record<StepMode, string>,
    joiners: { ALL: ", ", ANY: " hoặc " } satisfies Record<StepMode, string>,
    positionGone: "Chức vụ đã ngừng dùng",
    departmentGone: "Phòng ban đã ngừng dùng",
    person: "Người được chỉ định",
    headOf: (department: string) => `Trưởng của ${department}`,
    group: (department: string | null, position: string | null) =>
        `Bất kỳ ai ${[
            department && `ở ${department}`,
            position && `có chức vụ ${position}`,
        ]
            .filter(Boolean)
            .join(", ")}`,
    branch: (names: string[]) => `Nhánh ${names.join(" › ")}`,
    andOthers: (names: string, count: number) =>
        `${names} và ${count} người khác`,
    units: { HOURS: "giờ làm việc", DAYS: "ngày làm việc" } satisfies Record<
        TimeUnit,
        string
    >,
    deadline: (time: string, { escalate }: Pick<Deadline, "escalate">) =>
        `Hạn ${time}${escalate ? ", quá hạn thì chuyển lên cấp trên" : ""}`,
    informs: (names: string) => `Báo cho ${names}`,
    informsNobody: "Chưa tìm được người để báo",
    viewOnly: "Chỉ xem, không duyệt",
    undecided: "Chưa rõ có cần hay không, còn tùy các ô chưa điền",
    routeMissing:
        "Có bước chưa tìm được người duyệt. Liên hệ quản trị Workspace để được phân công.",
    changed: (what: string) => `Đã đổi ${what}`,
    chooseType: "Tạo đơn",
    chooseTypeDetail: "Chọn loại đơn bạn muốn gửi.",
    findType: "Tìm loại đơn",
    noType: "Không có loại đơn nào khớp.",
    otherCategory: "Khác",
    leaveCategory: "Nhân sự",
    leaveDescription: "Xin nghỉ theo ngày hoặc theo giờ.",
    createRequest: "Tạo đơn",
};

export const kindLabels: Record<FieldKind, string> = {
    TEXT: "Chữ ngắn",
    LONG_TEXT: "Đoạn văn dài",
    DATE: "Ngày",
    PERIOD: "Khoảng ngày",
    NUMBER: "Số",
    MONEY: "Số tiền",
    CHOICE: "Danh sách chọn",
    TABLE: "Bảng nhiều dòng",
};
/** Kiểu dùng được cho cột của bảng. */
export const columnKinds: FieldKind[] = [
    "TEXT",
    "NUMBER",
    "MONEY",
    "DATE",
    "CHOICE",
];

export const typeCopy = {
    title: "Loại đơn",
    description:
        "Tạo loại đơn riêng của Workspace. Nghỉ phép là loại có sẵn, số cấp duyệt của nó đặt ở trang ",
    list: "Các loại đơn đã tạo",
    none: "Workspace chưa tạo loại đơn nào.",
    name: "Tên loại đơn",
    status: "Trạng thái",
    release: "Bản đang dùng",
    actions: "Thao tác",
    draft: "Chưa phát hành",
    active: "Đang dùng",
    changed: "Có thay đổi chưa phát hành",
    archived: "Ngừng dùng",
    edit: "Sửa",
    archive: "Ngừng dùng",
    archiveTitle: (name: string) => `Ngừng dùng ${name}?`,
    archiveHelp:
        "Không ai gửi được đơn mới loại này. Đơn đang chạy vẫn được duyệt tiếp.",
    archivedDone: "Đã ngừng dùng loại đơn.",
    restore: "Dùng lại",
    restored: "Đã dùng lại loại đơn.",
    start: "Tạo loại đơn mới",
    startHelp:
        "Bắt đầu từ mẫu gần nhất rồi sửa cho đúng cách làm của công ty, hoặc từ form trống. Mẫu chưa ai thấy cho tới khi bạn phát hành.",
    templates: "Mẫu theo nghiệp vụ",
    findTemplate: "Tìm mẫu",
    noTemplate: "Không có mẫu nào khớp. Bạn có thể bắt đầu từ form trống.",
    blank: "Form trống",
    category: "Nhóm nghiệp vụ",
    categoryHint:
        "Chọn nhóm có sẵn hoặc gõ tên nhóm của công ty. Người gửi thấy các loại đơn xếp theo nhóm này.",
    about: "Mô tả ngắn",
    aboutHint: "Cho người gửi biết khi nào dùng loại đơn này.",
    newTitle: "Loại đơn mới",
    editDetail:
        "Người dùng chỉ thấy thay đổi sau khi bạn phát hành. Đơn đã gửi giữ nguyên form và tuyến duyệt cũ.",
    fields: "Các ô trên form",
    field: (index: number) => `Ô ${index}`,
    fieldLabel: "Tên ô",
    fieldKind: "Kiểu ô",
    required: "Bắt buộc nhập",
    hint: "Hướng dẫn dưới ô",
    unit: "Đơn vị",
    options: "Các lựa chọn",
    option: (index: number) => `Lựa chọn ${index}`,
    addOption: "Thêm lựa chọn",
    showWhen: "Khi nào hỏi ô này",
    showAlways: "Luôn hỏi",
    showWhenHint:
        "Ô đang ẩn không bắt buộc nhập, không được gửi đi và không dùng làm điều kiện trong tuyến duyệt.",
    showOptions: "Hỏi khi chọn một trong các giá trị",
    addField: "Thêm ô",
    columns: "Các cột của bảng",
    column: (index: number) => `Cột ${index}`,
    columnOf: (field: string, column: string) => `${field}, ${column}`,
    columnLabel: "Tên cột",
    columnKind: "Kiểu cột",
    addColumn: "Thêm cột",
    product: "Thành tiền tự tính",
    quantity: "Nhân cột số",
    price: "Với cột số tiền",
    chooseColumn: "Chọn cột",
    totalOf: "Cộng tổng cột",
    totalOfHint:
        "Người gửi thấy tổng dưới bảng. Nếu bảng bắt buộc nhập, tổng dùng được làm điều kiện trong tuyến duyệt.",
    noTotal: "Không cộng",
    defaultColumns: {
        name: "Tên",
        quantity: "Số lượng",
        price: "Đơn giá",
        sum: "Thành tiền",
    },
    steps: "Tuyến duyệt",
    stepsHelp:
        "Đơn đi từ trên xuống. Bấm dấu + để thêm bước, rẽ nhánh hoặc báo tin, bấm một thẻ để sửa. Người duyệt được tìm theo cơ cấu tổ chức khi đơn tới bước đó. Không ai duyệt đơn của chính mình.",
    diagram: "Sơ đồ tuyến duyệt",
    flowStart: "Nhân viên gửi đơn",
    flowEnd: "Đơn được duyệt",
    insert: "Thêm vào vị trí này",
    insertStep: "Bước duyệt",
    insertFork: "Rẽ nhánh theo điều kiện",
    insertInform: "Báo cho người khác biết",
    inform: (index: number) => `Báo tin ${index}`,
    informHelp:
        "Khi đơn tới chỗ này, những người dưới đây nhận thông báo và xem được nội dung đơn, kể cả các lượt sửa sau. Họ không duyệt và đơn đi tiếp ngay.",
    informed: (index: number) => `Người được báo ${index}`,
    informedName: "Tên người được báo",
    informedGroupHint: "Mọi người trong nhóm đều được báo. Tối đa 30 người.",
    addInformed: "Thêm người được báo",
    deadline: "Đặt thời hạn cho bước này",
    deadlineHelp:
        "Tính theo ngày và giờ làm việc ở trang Chính sách nghỉ, bỏ qua ngày nghỉ và ngày lễ. Hết hạn thì đơn vẫn chờ người duyệt, hệ thống không tự duyệt.",
    deadlineAmount: "Thời hạn",
    deadlineUnit: "Tính theo",
    remind: "Nhắc trước khi hết hạn",
    remindHint:
        "Cùng đơn vị với thời hạn và phải ngắn hơn. Để trống nếu không cần nhắc.",
    escalate: "Quá hạn thì chuyển cho quản lý của người duyệt",
    escalateHint:
        "Người cũ không còn duyệt được. Nếu phía trên không còn ai, quản trị sẽ được báo.",
    deadlineUnfinished: "Chưa đặt xong thời hạn",
    undo: "Hoàn tác",
    redo: "Làm lại",
    needsFix: "Cần sửa",
    personName: "Người duyệt được chỉ định",
    values: "Giá trị",
    selectHint: "Bấm một thẻ trong sơ đồ để sửa.",
    closePanel: "Xong",
    fork: (index: number) => `Rẽ nhánh ${index}`,
    forkHelp:
        "Đơn đi vào nhánh đầu tiên đúng điều kiện, tính từ trái sang. Nhánh cuối nhận mọi đơn còn lại. Hết nhánh, đơn đi tiếp bước ngay bên dưới.",
    branch: (name: string) => `Nhánh ${name}`,
    branchName: (index: number) => `Nhánh ${index}`,
    branchLabel: "Tên nhánh",
    branchHint: "Người gửi thấy tên này khi xem tuyến duyệt.",
    addBranch: "Thêm nhánh",
    left: "Xét sớm hơn",
    right: "Xét muộn hơn",
    otherwise: "Còn lại",
    otherwiseHelp: "Nhánh này nhận mọi đơn không vào các nhánh trên.",
    emptyBranch: "Không cần bước duyệt nào ở nhánh này",
    match: "Đơn vào nhánh này khi",
    matches: {
        ALL: "Đúng tất cả điều kiện",
        ANY: "Đúng ít nhất một điều kiện",
    },
    matchJoiners: { ALL: " và ", ANY: " hoặc " },
    check: (index: number) => `Điều kiện ${index}`,
    subject: "Xét theo",
    chooseSubject: "Chọn ô hoặc thông tin",
    requesterDepartment: "Phòng ban của người gửi",
    requesterPosition: "Chức vụ của người gửi",
    operator: "So sánh",
    operators: {
        AT_LEAST: "Từ mức",
        BELOW: "Dưới mức",
        BETWEEN: "Trong khoảng",
        IN: "Là một trong",
        NOT_IN: "Không phải",
    },
    from: "Từ",
    to: "Đến",
    below: "Dưới",
    amountHint: (unit: string) => `Tính bằng ${unit}.`,
    departmentsHint: "Gồm cả các phòng ban con.",
    addCheck: "Thêm điều kiện",
    unfinished: "Chưa đặt điều kiện",
    describe: {
        AT_LEAST: (label: string, from: string) => `${label} từ ${from}`,
        BELOW: (label: string, _: string, to: string) => `${label} dưới ${to}`,
        BETWEEN: (label: string, from: string, to: string) =>
            `${label} từ ${from} đến ${to}`,
        IN: (label: string, from: string) => `${label} là ${from}`,
        NOT_IN: (label: string, from: string) => `${label} không phải ${from}`,
    },
    specificPerson: "Một người cụ thể",
    headOf: "Trưởng của một phòng ban cụ thể",
    group: "Bất kỳ ai trong một nhóm",
    groupHint:
        "Mọi người trong nhóm cùng thấy đơn, ai quyết định trước thì xong bước. Nhóm tối đa 30 người.",
    department: "Phòng ban",
    groupPosition: "Chức vụ",
    chooseDepartment: "Chọn phòng ban",
    anyDepartment: "Mọi phòng ban",
    anyPosition: "Mọi chức vụ",
    simulate: "Chạy thử",
    simulateHelp:
        "Chọn một nhân viên, điền thử form rồi xem đơn sẽ đi qua ai. Không tạo đơn và không gửi thông báo.",
    simulateFor: "Người gửi thử",
    simulateRun: "Chạy thử",
    simulateNoPerson: "Chọn người gửi thử.",
    simulateResult: "Kết quả chạy thử",
    simulateBlocked: "Thiếu người duyệt",
    simulateUnclear: "Chưa đủ thông tin",
    simulatePassed: "Đơn gửi được",
    simulateStart: (name: string) => `${name} gửi đơn`,
    simulateReady: (count: number) =>
        `Đơn đi qua ${count} bước duyệt và bước nào cũng có người duyệt.`,
    simulateOpen: "Còn ô quyết định tuyến duyệt chưa điền nên có bước chưa rõ.",
    simulateMissing:
        "Có bước chưa tìm được người duyệt, nên nhân viên này chưa gửi được đơn. Kiểm tra trang Tổ chức hoặc đổi người duyệt.",
    simulateStale: "Loại đơn vừa thay đổi. Chạy thử lại để xem kết quả mới.",
    step: (index: number) => `Bước ${index}`,
    stepName: "Tên bước",
    stepNameHint:
        "Theo cách gọi của công ty, ví dụ Kiểm tra chứng từ. Người gửi và người duyệt thấy tên này.",
    approver: "Người duyệt",
    other: (index: number) => `Người duyệt cùng lúc ${index}`,
    addOther: "Thêm người duyệt cùng lúc",
    mode: "Khi nào bước này xong",
    modeHint:
        "Một người từ chối hoặc trả đơn thì bước này dừng ngay, dù chọn cách nào.",
    position: (name: string) => `Chức vụ: ${name}`,
    when: "Khi nào cần bước này",
    always: "Luôn cần",
    whenField: (label: string) => `Tùy theo ${label.toLowerCase()}`,
    deletedField: "ô đã xóa",
    atLeast: "Từ mức",
    atLeastHint: (unit: string) =>
        `Tính bằng ${unit}. Đơn đúng bằng mức này cũng qua bước này.`,
    anyOption: "Khi chọn một trong các giá trị",
    addStep: "Thêm bước duyệt",
    up: "Chuyển lên",
    down: "Chuyển xuống",
    remove: "Xóa",
    back: "Về danh sách",
    preview: "Xem trước form",
    save: "Lưu nháp",
    done: "Đã thực hiện",
    saved: "Đã lưu nháp. Người dùng chưa thấy thay đổi này.",
    unsaved: "Có thay đổi chưa lưu.",
    leaveTitle: "Có thay đổi chưa lưu",
    leaveHelp:
        "Bạn đang rời trang soạn loại đơn. Những thay đổi sau lần lưu gần nhất sẽ mất nếu không lưu.",
    stay: "Ở lại",
    saveAndLeave: "Lưu rồi rời đi",
    discard: "Bỏ thay đổi",
    publish: "Phát hành",
    publishTitle: (name: string) => `Phát hành ${name}?`,
    publishHelp:
        "Mọi thành viên thấy form này khi tạo đơn mới. Đơn đã gửi không bị ảnh hưởng.",
    published: "Đã phát hành. Thành viên có thể gửi đơn theo bản này.",
    archivedNotice:
        "Loại đơn này đang ngừng dùng. Dùng lại trước khi phát hành.",
    invalid: "Chưa phát hành được",
    failed: "Chưa thực hiện được",
    stale: "Loại đơn này vừa được người khác sửa. Tải lại trang để xem bản mới, thay đổi chưa lưu của bạn sẽ mất.",
    problems: {
        name: "Nhập tên loại đơn.",
        noFields: "Thêm ít nhất một ô.",
        fieldLabel: (index: number) => `Ô ${index}: nhập tên ô.`,
        fieldDuplicate: (index: number) => `Ô ${index}: tên ô bị trùng.`,
        options: (index: number) =>
            `Ô ${index}: cần ít nhất hai lựa chọn, có tên và không trùng nhau.`,
        showWhen: (index: number) =>
            `Ô ${index}: chọn lại ô và giá trị quyết định khi nào hỏi ô này. Ô quyết định phải là danh sách chọn và luôn được hỏi.`,
        tables: (count: number) => `Một form có tối đa ${count} bảng.`,
        columns: (index: number) =>
            `Ô ${index}: bảng cần ít nhất một cột để nhập, các cột có tên và không trùng nhau.`,
        product: (index: number) =>
            `Ô ${index}: cột tự tính cần một cột số và một cột số tiền.`,
        noSteps:
            "Đơn nào cũng phải qua ít nhất một bước duyệt. Thêm một bước luôn cần, hoặc thêm bước vào những nhánh đang trống.",
        tooLong: (count: number) =>
            `Tuyến duyệt quá dài. Một đơn đi qua tối đa ${count} bước.`,
        approver: (index: number) => `Bước ${index}: chọn đủ người duyệt.`,
        department: (index: number) =>
            `Bước ${index}: phòng ban đã ngừng dùng, chọn phòng ban khác.`,
        branchName: (name: string) => `${name}: nhập tên nhánh.`,
        branchDuplicate: (name: string) => `Nhánh ${name}: tên nhánh bị trùng.`,
        checkField: (name: string) =>
            `Nhánh ${name}: mỗi điều kiện phải dựa vào một ô bắt buộc nhập và luôn được hỏi, hoặc phòng ban, chức vụ của người gửi.`,
        checkValue: (name: string) =>
            `Nhánh ${name}: nhập mức lớn hơn 0 theo thứ tự tăng dần, hoặc chọn ít nhất một giá trị.`,
        checkGone: (name: string) =>
            `Nhánh ${name}: có phòng ban hoặc chức vụ đã ngừng dùng.`,
        position: (index: number) =>
            `Bước ${index}: chức vụ đã ngừng dùng, chọn người duyệt khác.`,
        deadline: (index: number) =>
            `Bước ${index}: thời hạn từ 1 đến 200 giờ hoặc 60 ngày, và thời gian nhắc phải ngắn hơn thời hạn.`,
        informPeople: (index: number) =>
            `Báo tin ${index}: chọn đủ người và không trùng nhau.`,
        informGone: (index: number) =>
            `Báo tin ${index}: có phòng ban hoặc chức vụ đã ngừng dùng.`,
        duplicate: (index: number) =>
            `Bước ${index}: người duyệt cùng lúc bị trùng.`,
        conditionField: (index: number) =>
            `Bước ${index}: điều kiện phải dựa vào một ô bắt buộc nhập và luôn được hỏi.`,
        conditionValue: (index: number) =>
            `Bước ${index}: nhập mức lớn hơn 0, hoặc chọn ít nhất một giá trị.`,
    },
};
