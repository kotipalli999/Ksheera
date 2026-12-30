
// ===================================
// Ksheera Common SweetAlert2 System
// ===================================

// Success message
function showSuccess(title, message) {
    Swal.fire({
        icon: "success",
        title: title || "Success!",
        text: message || "Operation completed successfully.",
        timer: 2500,
        timerProgressBar: true,
        showConfirmButton: false
    });
}

// Error message
function showError(title, message) {
    Swal.fire({
        icon: "error",
        title: title || "Something went wrong!",
        text: message || "Please try again.",
        confirmButtonText: "OK",
        confirmButtonColor: "#dc2626"
    });
}

// Warning message
function showWarning(title, message) {
    Swal.fire({
        icon: "warning",
        title: title || "Warning!",
        text: message || "Please check your input.",
        confirmButtonText: "OK",
        confirmButtonColor: "#f59e0b"
    });
}

// Information message
function showInfo(title, message) {
    Swal.fire({
        icon: "info",
        title: title || "Information",
        text: message || "",
        confirmButtonText: "OK"
    });
}

// Delete / Important action confirmation
async function confirmAction(
    title,
    message,
    confirmText = "Yes, Continue"
) {
    const result = await Swal.fire({
        icon: "warning",
        title: title || "Are you sure?",
        text: message || "Do you want to continue?",
        showCancelButton: true,
        confirmButtonText: confirmText,
        cancelButtonText: "Cancel",
        confirmButtonColor: "#dc2626",
        cancelButtonColor: "#64748b",
        reverseButtons: true
    });

    return result.isConfirmed;
}

// Loading popup
function showLoading(message = "Please wait...") {
    Swal.fire({
        title: message,
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });
}

// Close loading popup
function closeAlert() {
    Swal.close();
}
