/** Câu chữ của trang soạn loại đơn và trang danh sách loại đơn. */
export const builderCopy = {
    tabs: "Các phần của loại đơn",
    tab: {
        general: "1. Thông tin chung",
        form: "2. Form",
        route: "3. Tuyến duyệt",
        publish: "4. Kiểm tra, phát hành",
    },
    toFix: (count: number) => `${count} việc cần sửa`,
    current: (release: number) => `Bản đang dùng: ${release}`,
    review: "Kiểm tra và phát hành",

    notSaved: "Chưa lưu. Sau lần lưu đầu, bản nháp được tự lưu.",
    pending: "Có thay đổi chưa lưu",
    saving: "Đang lưu",
    upToDate: "Đã lưu",
    savedAt: (time: string) => `Đã lưu lúc ${time}`,
    saveFailed: "Chưa lưu được",
    retry: "Thử lại",
    nameFirst: "Nhập tên loại đơn để lưu",
    stopped: "Đã dừng tự lưu",
    staleTitle: "Người khác vừa sửa loại đơn này",
    staleHelp:
        "Bản của họ không bị ghi đè. Chữ bạn đã gõ vẫn còn trên trang này nhưng không được lưu nữa. Mở bản mới nhất trong tab khác, chép lại phần cần giữ, rồi đóng trang này.",
    openLatest: "Mở bản mới nhất trong tab khác",

    unnamed: "(chưa có tên)",
    unnamedType: "Loại đơn chưa có tên",
    fieldList: "Các ô trên form",
    noFields: "Form chưa có ô nào. Thêm ô bằng các nút bên dưới.",
    add: "Thêm ô",
    addKind: (kind: string) => `Thêm ô: ${kind}`,
    full: (count: number) => `Một form có tối đa ${count} ô.`,
    required: "Bắt buộc",
    shownWhen: (field: string, options: string) =>
        `Chỉ hỏi khi ${field} là ${options}`,
    shownUnfinished: "Chưa chọn xong khi nào hỏi ô này",
    up: "Lên",
    down: "Xuống",
    duplicate: "Nhân bản",
    copyOf: (name: string) => `${name.slice(0, 90)} (bản sao)`,
    optionsHint: "Mỗi dòng một lựa chọn. Dán được từ Excel.",
    tooManyOptions: (max: number, over: number) =>
        `Tối đa ${max} lựa chọn. ${over} dòng cuối chưa được dùng.`,
    longOption: (max: number) =>
        `Mỗi lựa chọn tối đa ${max} ký tự. Phần dư của dòng dài hơn chưa được dùng.`,
    columnRequired: "Bắt buộc",
    columnActions: (column: string) => `Thao tác khác với ${column}`,

    edit: "Sửa",
    preview: "Xem trước",
    panes: "Sửa hoặc xem trước",
    previewTitle: "Đơn thực tế sẽ như thế này",
    views: "Góc nhìn",
    view: {
        requester: "Người gửi",
        approver: "Người duyệt",
        phone: "Điện thoại",
    },
    requesterHelp: "Điền thử được. Không gửi và không lưu những gì bạn điền.",
    approverHelp:
        "Người duyệt đọc đơn như thế này. Ô bạn chưa điền thử ở góc nhìn Người gửi được thay bằng dữ liệu ví dụ.",
    example: "Nội dung ví dụ",
    exampleRequester: "Nhân viên A (ví dụ)",
    hidden: (field: string, when: string) => `Ô ${field} đang ẩn. ${when}.`,
    reveal: "Hiện ô này",

    toFixTitle: "Việc cần sửa",
    toFixHelp: "Bấm vào một việc để tới đúng chỗ.",
    nothingToFix: "Không còn việc cần sửa",
    nothingToFixHelp: "Form và tuyến duyệt đã đủ để phát hành.",
    changesTitle: "Thay đổi so với bản đang dùng",
    firstRelease: "Loại đơn này chưa phát hành lần nào, nên mọi thứ đều mới.",
    noChanges: "Bản đang soạn giống bản đang dùng. Không có gì để phát hành.",
    otherChange: "Có thay đổi nhỏ khác.",

    newType: "Tạo loại đơn mới",
    copyType: "Nhân bản",
    find: "Tìm loại đơn",
    allCategories: "Mọi nhóm",
    noCategory: "Chưa xếp nhóm",
    allStates: "Mọi trạng thái",
    noMatch: "Không có loại đơn nào khớp. Thử tên khác hoặc bỏ bớt bộ lọc.",
    count: (shown: number, all: number) =>
        shown === all ? `${all} loại đơn` : `${shown} trên ${all} loại đơn`,
    running: "Đơn đang chạy",
    lastRelease: "Phát hành gần nhất",
    releaseNumber: (release: number) => `Bản ${release}`,
    more: (name: string) => `Thao tác khác với ${name}`,

    change: {
        name: (from: string, to: string) =>
            `Đổi tên loại đơn ${from} thành ${to}`,
        category: (to: string) =>
            to ? `Xếp vào nhóm ${to}` : "Bỏ nhóm nghiệp vụ",
        description: "Đổi câu mô tả",
        field: (label: string) => `Ô ${label}`,
        column: (label: string, table: string) => `Cột ${label} của ${table}`,
        added: (what: string) => `Thêm ${lower(what)}`,
        removed: (what: string) => `Bỏ ${lower(what)}`,
        renamed: (what: string, to: string) =>
            `Đổi tên ${lower(what)} thành ${to}`,
        order: "Đổi thứ tự các ô",
        columnOrder: (table: string) => `Đổi thứ tự các cột của ${table}`,
        turned: (what: string, from: string, to: string) =>
            `${what} đổi từ ${from} sang ${to}`,
        required: (what: string) => `${what} giờ bắt buộc nhập`,
        optional: (what: string) => `${what} không còn bắt buộc nhập`,
        hint: (what: string) => `${what}: đổi câu hướng dẫn`,
        unit: (what: string, to: string) =>
            to ? `${what}: đổi đơn vị thành ${to}` : `${what}: bỏ đơn vị`,
        optionsAdded: (what: string, names: string) =>
            `${what}: thêm lựa chọn ${names}`,
        optionsRemoved: (what: string, names: string) =>
            `${what}: bỏ lựa chọn ${names}`,
        optionRenamed: (what: string, from: string, to: string) =>
            `${what}: đổi lựa chọn ${from} thành ${to}`,
        optionOrder: (what: string) => `${what}: đổi thứ tự các lựa chọn`,
        when: (what: string, when?: string) =>
            when ? `${what}: ${lower(when)}` : `${what} giờ luôn được hỏi`,
        factors: (what: string) => `${what}: đổi cách tính`,
        total: (table: string, column?: string) =>
            column
                ? `${table}: cộng tổng cột ${column}`
                : `${table}: không cộng tổng nữa`,
        addedStep: (step: string, who: string) => `Thêm ${lower(step)}: ${who}`,
        removedStep: (who: string) => `Bỏ bước duyệt của ${who}`,
        stepName: (step: string, name: string) =>
            name ? `${step} đổi tên thành ${name}` : `${step}: bỏ tên bước`,
        mode: (step: string, mode: string) => `${step}: ${lower(mode)}`,
        condition: (step: string, when?: string) =>
            when ? `${step} chỉ cần ${lower(when)}` : `${step} giờ luôn cần`,
        deadline: (step: string, deadline?: string) =>
            deadline ? `${step}: ${lower(deadline)}` : `${step}: bỏ thời hạn`,
        reminder: (step: string) => `${step}: đổi giờ nhắc trước hạn`,
        addedInform: (who: string) => `Thêm báo tin cho ${who}`,
        removedInform: (who: string) => `Bỏ báo tin cho ${who}`,
        addedFork: (fork: string, names: string) =>
            `Thêm ${lower(fork)} với các nhánh ${names}`,
        removedFork: (names: string) => `Bỏ rẽ nhánh có các nhánh ${names}`,
        addedBranch: (fork: string, name: string) =>
            `${fork}: thêm nhánh ${name}`,
        removedBranch: (fork: string, name: string) =>
            `${fork}: bỏ nhánh ${name}`,
        renamedBranch: (from: string, to: string) =>
            `Đổi tên nhánh ${from} thành ${to}`,
        branchCondition: (name: string, from: string, to: string) =>
            `Nhánh ${name} đổi điều kiện từ ${lower(from)} sang ${lower(to)}`,
        branchOrder: (fork: string) => `${fork}: đổi thứ tự xét các nhánh`,
    },
};

function lower(text: string) {
    return text.charAt(0).toLowerCase() + text.slice(1);
}
