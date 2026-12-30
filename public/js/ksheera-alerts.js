
// ===================================
// Ksheera Premium SweetAlert System
// ===================================

const ksheeraAlertTheme = {
    customClass: {
        popup: "ksheera-popup"
    },
    buttonsStyling: false,
    backdrop: "rgba(5, 10, 25, 0.70)"
};

// Success
function showSuccess(title, message) {
    Swal.fire({
        ...ksheeraAlertTheme,
        icon: "success",
        title: title || "Success!",
        text: message || "Operation completed successfully.",
        timer: 2500,
        timerProgressBar: true,
        showConfirmButton: false
    });
}

// Error
function showError(title, message) {
    Swal.fire({
        ...ksheeraAlertTheme,
        icon: "error",
        title: title || "Something went wrong!",
        text: message || "Please try again.",
        confirmButtonText: "OK",
        confirmButtonColor: "#dc2626"
    });
}

// Warning
function showWarning(title, message) {
    Swal.fire({
        ...ksheeraAlertTheme,
        icon: "warning",
        title: title || "Warning!",
        text: message || "Please check your input.",
        confirmButtonText: "OK"
    });
}

// Information
function showInfo(title, message) {
    Swal.fire({
        ...ksheeraAlertTheme,
        icon: "info",
        title: title || "Information",
        text: message || "",
        confirmButtonText: "OK"
    });
}

// Confirmation
async function confirmAction(
    title,
    message,
    confirmText = "Yes, Continue"
) {
    const result = await Swal.fire({
        ...ksheeraAlertTheme,
        icon: "warning",
        title: title || "Are you sure?",
        text: message || "Do you want to continue?",
        showCancelButton: true,
        confirmButtonText: confirmText,
        cancelButtonText: "Cancel",
        reverseButtons: true
    });

    return result.isConfirmed;
}

// Loading
function showLoading(message = "Please wait...") {
    Swal.fire({
        ...ksheeraAlertTheme,
        title: message,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });
}

// Close
function closeAlert() {
    Swal.close();
}
