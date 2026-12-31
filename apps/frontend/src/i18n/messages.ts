export const messages = {
    brand: "JinFlow",
    title: "Trạng thái hệ thống",
    summary:
        "Kiểm tra đường kết nối đến JinFlow và khả năng phục vụ của hệ thống.",
    backend: "Máy chủ ứng dụng",
    backendHelp: "Kết nối và tình trạng hoạt động",
    readiness: "Khả năng phục vụ",
    readinessHelp: "Mức độ sẵn sàng của hệ thống",
    connected: "Đã kết nối",
    ready: "Sẵn sàng",
    unready: "Chưa sẵn sàng",
    uncertain: "Chưa xác định",
    unavailable: "Mất kết nối",
    checking: "Đang kiểm tra",
    retry: "Thử lại",
    recheck: "Kiểm tra lại",
    lastChecked: "Lần kiểm tra gần nhất",
    notChecked: "Chưa có kết quả kiểm tra",
    correlation: "Mã tham chiếu",
    status: {
        checking: {
            label: "Đang kiểm tra",
            detail: "JinFlow đang xác nhận trạng thái kết nối.",
        },
        ready: {
            label: "Hệ thống sẵn sàng",
            detail: "JinFlow đã kết nối và sẵn sàng phục vụ.",
        },
        unready: {
            label: "Hệ thống chưa sẵn sàng",
            detail: "JinFlow có phản hồi nhưng chưa thể phục vụ. Vui lòng thử lại sau.",
        },
        disconnected: {
            label: "Không kết nối được hệ thống",
            detail: "Chưa nhận được phản hồi từ JinFlow. Bạn có thể thử kết nối lại.",
        },
        unknown: {
            label: "Chưa xác định được trạng thái",
            detail: "Phản hồi nhận được chưa đủ để xác nhận trạng thái của JinFlow.",
        },
    },
} as const;
