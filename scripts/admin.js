import {
  supabase,
  getCurrentUser,
  checkApproved,
  logout
} from "./config.js";

const calendar = document.getElementById(
  "admin-reservation-calendar"
);
const calendarMonthLabel = document.getElementById(
  "calendar-month-label"
);
const adminMessage = document.getElementById(
  "admin-message"
);
const reservationDetailDialog = document.getElementById(
  "reservation-detail-dialog"
);
const reservationDetailContent = document.getElementById(
  "reservation-detail-content"
);

const SEOUL_TIME_ZONE = "Asia/Seoul";
const WEEKDAY_LABELS = [
  "일",
  "월",
  "화",
  "수",
  "목",
  "금",
  "토"
];

const seoulDateFormatter = new Intl.DateTimeFormat(
  "en-CA",
  {
    timeZone: SEOUL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }
);

const seoulTimeFormatter = new Intl.DateTimeFormat(
  "ko-KR",
  {
    timeZone: SEOUL_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }
);

const seoulDateDetailFormatter = new Intl.DateTimeFormat(
  "ko-KR",
  {
    timeZone: SEOUL_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  }
);

const seoulDateTimeFormatter = new Intl.DateTimeFormat(
  "ko-KR",
  {
    timeZone: SEOUL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }
);

let allReservations = [];
let visibleYear;
let visibleMonth;

document
  .getElementById("logout-button")
  .addEventListener("click", logout);

document
  .getElementById("refresh-button")
  .addEventListener("click", loadReservations);

document
  .getElementById("calendar-prev-button")
  .addEventListener("click", () => {
    moveVisibleMonth(-1);
  });

document
  .getElementById("calendar-next-button")
  .addEventListener("click", () => {
    moveVisibleMonth(1);
  });

document
  .getElementById("calendar-today-button")
  .addEventListener("click", () => {
    setVisibleMonthToToday();
    renderCalendar();
  });

document
  .getElementById("reservation-detail-close")
  .addEventListener("click", closeReservationDetails);

calendar.addEventListener("click", (event) => {
  const reservationButton = event.target.closest(
    "[data-reservation-id]"
  );

  if (!reservationButton) {
    return;
  }

  openReservationDetails(
    reservationButton.dataset.reservationId
  );
});

function setRelatedRangeBarHighlight(reservationId, highlighted) {
  calendar
    .querySelectorAll(".calendar-range-bar[data-reservation-id]")
    .forEach((bar) => {
      if (bar.dataset.reservationId === reservationId) {
        bar.classList.toggle("is-related-hover", highlighted);
      }
    });
}

calendar.addEventListener("mouseover", (event) => {
  const rangeBar = event.target.closest(".calendar-range-bar");

  if (rangeBar) {
    setRelatedRangeBarHighlight(rangeBar.dataset.reservationId, true);
  }
});

calendar.addEventListener("mouseout", (event) => {
  const rangeBar = event.target.closest(".calendar-range-bar");

  if (!rangeBar) {
    return;
  }

  const relatedBar = event.relatedTarget instanceof Element
    ? event.relatedTarget.closest(".calendar-range-bar")
    : null;

  if (relatedBar?.dataset.reservationId === rangeBar.dataset.reservationId) {
    return;
  }

  setRelatedRangeBarHighlight(rangeBar.dataset.reservationId, false);
});

calendar.addEventListener("focusin", (event) => {
  const rangeBar = event.target.closest(".calendar-range-bar");

  if (rangeBar) {
    setRelatedRangeBarHighlight(rangeBar.dataset.reservationId, true);
  }
});

calendar.addEventListener("focusout", (event) => {
  const rangeBar = event.target.closest(".calendar-range-bar");

  if (!rangeBar) {
    return;
  }

  const relatedBar = event.relatedTarget instanceof Element
    ? event.relatedTarget.closest(".calendar-range-bar")
    : null;

  if (relatedBar?.dataset.reservationId === rangeBar.dataset.reservationId) {
    return;
  }

  setRelatedRangeBarHighlight(rangeBar.dataset.reservationId, false);
});

reservationDetailDialog.addEventListener("click", (event) => {
  if (event.target === reservationDetailDialog) {
    closeReservationDetails();
  }
});

reservationDetailDialog.addEventListener("close", () => {
  document.body.classList.remove("modal-open");
});

reservationDetailContent.addEventListener("click", async (event) => {
  const deleteReservationButton = event.target.closest(
    "[data-delete-reservation]"
  );

  if (deleteReservationButton) {
    await deleteReservationPermanently(deleteReservationButton);
    return;
  }

  const downloadButton = event.target.closest(
    "[data-download-bucket]"
  );

  if (downloadButton) {
    await downloadPrivateFile(downloadButton);
    return;
  }

  const reservationDecisionButton = event.target.closest(
    "[data-reservation-decision]"
  );

  if (reservationDecisionButton) {
    await reviewReservation(reservationDecisionButton);
    return;
  }

  const reportDecisionButton = event.target.closest(
    "[data-report-decision]"
  );

  if (reportDecisionButton) {
    await reviewUsageReport(reportDecisionButton);
  }
});

reservationDetailContent.addEventListener("input", (event) => {
  const confirmationInput = event.target.closest(
    "[data-delete-reservation-confirmation]"
  );

  if (!confirmationInput) {
    return;
  }

  const dangerZone = confirmationInput.closest(".admin-danger-zone");
  const deleteButton = dangerZone?.querySelector(
    "[data-delete-reservation]"
  );
  const message = dangerZone?.querySelector(
    "[data-delete-reservation-message]"
  );
  const confirmed = confirmationInput.value.trim() === "삭제";

  if (deleteButton) {
    deleteButton.disabled = !confirmed;
  }

  if (message) {
    message.textContent = confirmationInput.value && !confirmed
      ? "완전 삭제하려면 '삭제'를 정확히 입력해 주세요."
      : "";
    message.classList.toggle(
      "error",
      Boolean(confirmationInput.value && !confirmed)
    );
  }
});

reservationDetailContent.addEventListener("submit", async (event) => {
  const dateForm = event.target.closest("[data-reservation-date-form]");

  if (!dateForm) {
    return;
  }

  event.preventDefault();
  await updateReservationDates(dateForm);
});

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showMessage(message, isError = false) {
  adminMessage.textContent = message;
  adminMessage.classList.toggle(
    "error-message",
    isError
  );
  adminMessage.hidden = !message;
}

function formatProfessorName(value) {
  const name = String(value ?? "")
    .trim()
    .replace(/\s*교수님\s*연구실\s*$/, "")
    .replace(/\s*교수님\s*$/, "")
    .trim();

  return name ? `${name} 교수님` : "-";
}

function formatLaboratoryName(value) {
  const name = String(value ?? "")
    .trim()
    .replace(/\s*연구실\s*$/, "")
    .trim();

  return name ? `${name} 연구실` : "-";
}

function getDateParts(value = new Date()) {
  const parts = seoulDateFormatter.formatToParts(
    new Date(value)
  );
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
}

function makeDateKey(year, month, day) {
  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0")
  ].join("-");
}

function getReservationDateKey(reservation) {
  const { year, month, day } = getDateParts(
    reservation.start_at
  );

  return makeDateKey(year, month, day);
}

function isDateRangeReservation(reservation) {
  return reservation.reservation_mode === "date_range";
}

function formatRoomNumber(value) {
  const roomNumber = Number(value);
  return Number.isInteger(roomNumber) && roomNumber >= 100 && roomNumber <= 999
    ? `${roomNumber}호`
    : "호실 미지정";
}

function getReservationEndDateKey(reservation) {
  const { year, month, day } = getDateParts(reservation.end_at);
  return makeDateKey(year, month, day);
}

function getDateKeysInRange(startDate, endDate) {
  const keys = [];
  const current = new Date(`${startDate}T12:00:00Z`);
  const last = new Date(`${endDate}T12:00:00Z`);

  while (current <= last && keys.length <= 31) {
    keys.push(makeDateKey(
      current.getUTCFullYear(),
      current.getUTCMonth() + 1,
      current.getUTCDate()
    ));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return keys;
}

function formatReservationDateRange(reservation) {
  const startLabel = formatDateDetail(reservation.start_at);
  const endLabel = formatDateDetail(reservation.end_at);

  return getReservationDateKey(reservation) ===
    getReservationEndDateKey(reservation)
    ? startLabel
    : `${startLabel} ~ ${endLabel}`;
}

function formatTime(value) {
  if (!value) {
    return "--:--";
  }

  return seoulTimeFormatter.format(new Date(value));
}

function formatDateDetail(value) {
  if (!value) {
    return "-";
  }

  return seoulDateDetailFormatter.format(new Date(value));
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  return seoulDateTimeFormatter.format(new Date(value));
}

function formatDuration(startValue, endValue) {
  const start = new Date(startValue).getTime();
  const end = new Date(endValue).getTime();
  const hours = (end - start) / (60 * 60 * 1000);

  if (!Number.isFinite(hours) || hours <= 0) {
    return "-";
  }

  return `${Number(hours.toFixed(2))}시간`;
}

function getStatusLabel(status) {
  const labels = {
    documents_pending: "이용 준비",
    ready: "이용 가능",
    completed: "이용 완료",
    cancelled: "취소"
  };

  return labels[status] ?? status ?? "상태 미확인";
}

function getApprovalStatusInfo(status) {
  const statuses = {
    pending: {
      label: "승인 대기",
      className: "status-documents_pending"
    },
    approved: {
      label: "승인 완료",
      className: "status-ready"
    },
    rejected: {
      label: "승인 거절",
      className: "status-cancelled"
    }
  };

  return statuses[status] ?? statuses.approved;
}

function getReportStatusInfo(status) {
  const statuses = {
    pending: {
      label: "승인 대기",
      className: "status-documents_pending"
    },
    approved: {
      label: "승인 완료",
      className: "status-ready"
    },
    rejected: {
      label: "반려",
      className: "status-cancelled"
    }
  };

  return statuses[status] ?? statuses.pending;
}

function normalizeRelatedRows(value) {
  if (Array.isArray(value)) {
    return value;
  }

  return value ? [value] : [];
}

function getLatestReport(reports) {
  return normalizeRelatedRows(reports).sort(
    (first, second) =>
      new Date(second.created_at ?? 0) -
      new Date(first.created_at ?? 0)
  )[0] ?? null;
}

function sanitizeFilePart(value, fallback = "미입력") {
  const sanitized = String(value ?? "")
    .trim()
    .replace(/[\\/:*?"<>|#%]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60);

  return sanitized || fallback;
}

function getPathExtension(path) {
  const fileName = String(path ?? "").split("/").pop() ?? "";
  const extension = fileName.includes(".")
    ? fileName.split(".").pop().toLowerCase()
    : "pdf";

  return extension === "jpeg" ? "jpg" : extension;
}

function renderReportReviewActions(
  reservationId,
  reviewStatus,
  includeReject = true
) {
  if (reviewStatus === "approved") {
    return `
      <button
        type="button"
        class="danger-button"
        data-reservation-id="${escapeHtml(reservationId)}"
        data-report-decision="pending"
      >승인 취소</button>
    `;
  }

  return `
    ${includeReject && reviewStatus !== "rejected"
      ? `
        <button
          type="button"
          class="danger-button"
          data-reservation-id="${escapeHtml(reservationId)}"
          data-report-decision="rejected"
        >이용확인서 반려</button>
      `
      : ""}
    <button
      type="button"
      data-reservation-id="${escapeHtml(reservationId)}"
      data-report-decision="approved"
    >이용확인서 승인</button>
  `;
}

function renderDetailItem(label, value, className = "") {
  return `
    <div class="admin-detail-item${className ? ` ${className}` : ""}">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value || "-")}</dd>
    </div>
  `;
}

async function downloadPrivateFile(button) {
  const bucket = button.dataset.downloadBucket;
  const path = button.dataset.downloadPath;
  const fileName = button.dataset.downloadName;
  const fileAction = button.dataset.fileAction ?? "download";
  const previewWindow = fileAction === "view"
    ? window.open("about:blank", "_blank")
    : null;

  if (!bucket || !path || !fileName) {
    showMessage("다운로드할 파일 정보가 올바르지 않습니다.", true);
    return;
  }

  button.disabled = true;

  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .download(path);

    if (error) {
      throw error;
    }

    const objectUrl = URL.createObjectURL(data);

    if (fileAction === "view" && previewWindow) {
      previewWindow.location.href = objectUrl;
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 60000);
    } else {
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1000);
    }
  } catch (error) {
    previewWindow?.close();
    showMessage(`파일 다운로드 오류: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
}

async function reviewReservation(button) {
  const reservationId = button.dataset.reservationId;
  const decision = button.dataset.reservationDecision;
  const actionLabel = decision === "approved" ? "승인" : "거절";

  if (!confirm(`이 예약 신청을 ${actionLabel}하시겠습니까?`)) {
    return;
  }

  const note = prompt(
    decision === "approved"
      ? "관리자 메모가 있으면 입력해 주세요. (선택)"
      : "거절 사유를 입력해 주세요. (선택)",
    ""
  );

  if (note === null) {
    return;
  }

  button.disabled = true;

  const { error } = await supabase.rpc(
    "admin_review_reservation",
    {
      p_reservation_id: reservationId,
      p_decision: decision,
      p_note: note.trim() || null
    }
  );

  if (error) {
    showMessage(`예약 ${actionLabel} 오류: ${error.message}`, true);
    button.disabled = false;
    return;
  }

  await loadReservations();
  openReservationDetails(reservationId);
}

async function deleteReservationPermanently(button) {
  const reservationId = button.dataset.deleteReservation;
  const reservation = allReservations.find(
    (item) => String(item.id) === String(reservationId)
  );

  if (!reservation) {
    showMessage("삭제할 예약정보를 찾지 못했습니다.", true);
    return;
  }

  const requesterName = reservation.requester_name || "이름 없음";
  const dangerZone = button.closest(".admin-danger-zone");
  const confirmationInput = dangerZone?.querySelector(
    "[data-delete-reservation-confirmation]"
  );
  const inlineMessage = dangerZone?.querySelector(
    "[data-delete-reservation-message]"
  );

  if (confirmationInput?.value.trim() !== "삭제") {
    if (inlineMessage) {
      inlineMessage.textContent =
        "완전 삭제하려면 '삭제'를 정확히 입력해 주세요.";
      inlineMessage.classList.add("error");
    }
    return;
  }

  button.disabled = true;
  button.textContent = "완전 삭제 중...";

  if (inlineMessage) {
    inlineMessage.textContent = "예약과 연결 데이터를 삭제하고 있습니다.";
    inlineMessage.classList.remove("error", "success");
  }

  try {
    const reportPaths = normalizeRelatedRows(
      reservation.usage_reports
    )
      .map((report) => report.file_path)
      .filter(Boolean);

    if (reportPaths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from("usage-reports")
        .remove(reportPaths);

      if (storageError) {
        throw new Error(`이용확인서 파일 삭제 오류: ${storageError.message}`);
      }
    }

    const { error } = await supabase.rpc(
      "admin_delete_reservation",
      { p_reservation_id: reservationId }
    );

    if (error) {
      throw error;
    }

    closeReservationDetails();
    await loadReservations();
    showMessage(`${requesterName}님의 예약을 완전히 삭제했습니다.`);
  } catch (error) {
    const normalizedMessage = String(error.message ?? "").toLowerCase();
    const errorMessage =
      normalizedMessage.includes("admin_delete_reservation") &&
      normalizedMessage.includes("schema cache")
        ? "삭제 함수가 Supabase에 설치되지 않았습니다. SQL Editor에서 supabase-admin-reservation-delete.sql을 실행한 뒤 다시 시도해 주세요."
        : `예약 완전 삭제 오류: ${error.message}`;

    if (inlineMessage) {
      inlineMessage.textContent = errorMessage;
      inlineMessage.classList.remove("success");
      inlineMessage.classList.add("error");
    } else {
      alert(errorMessage);
    }

    button.disabled = false;
    button.textContent = "예약 완전 삭제";
  }
}

async function reviewUsageReport(button) {
  const reservationId = button.dataset.reservationId;
  const decision = button.dataset.reportDecision;
  const actionLabels = {
    approved: "승인",
    rejected: "반려",
    pending: "승인 취소"
  };
  const actionLabel = actionLabels[decision] ?? "처리";

  if (!confirm(`이 이용확인서를 ${actionLabel}하시겠습니까?`)) {
    return;
  }

  const note = decision === "pending"
    ? ""
    : prompt(
      decision === "approved"
        ? "관리자 메모가 있으면 입력해 주세요. (선택)"
        : "반려 사유를 입력해 주세요.",
      ""
    );

  if (note === null) {
    return;
  }

  if (decision === "rejected" && !note.trim()) {
    alert("반려 사유를 입력해 주세요.");
    return;
  }

  button.disabled = true;

  const { error } = await supabase.rpc(
    "admin_review_reservation_report",
    {
      p_reservation_id: reservationId,
      p_decision: decision,
      p_note: note.trim() || null
    }
  );

  if (error) {
    showMessage(`이용확인서 ${actionLabel} 오류: ${error.message}`, true);
    button.disabled = false;
    return;
  }

  await loadReservations();
  openReservationDetails(reservationId);
}

async function updateReservationDates(form) {
  const reservationId = form.dataset.reservationId;
  const startDateInput = form.elements.start_date;
  const endDateInput = form.elements.end_date;
  const submitButton = form.querySelector('[type="submit"]');
  const formMessage = form.querySelector("[data-reservation-date-message]");
  const startDate = startDateInput?.value ?? "";
  const endDate = endDateInput?.value ?? "";

  formMessage.textContent = "";
  formMessage.classList.remove("error", "success");

  if (!startDate || !endDate) {
    formMessage.textContent = "시작 날짜와 종료 날짜를 모두 선택해 주세요.";
    formMessage.classList.add("error");
    return;
  }

  if (endDate < startDate) {
    formMessage.textContent = "종료 날짜는 시작 날짜 이후여야 합니다.";
    formMessage.classList.add("error");
    return;
  }

  if (!confirm(`${startDate} ~ ${endDate}로 예약 날짜를 변경하시겠습니까?`)) {
    return;
  }

  submitButton.disabled = true;
  startDateInput.disabled = true;
  endDateInput.disabled = true;
  formMessage.textContent = "예약 날짜를 변경하는 중입니다.";

  const { error } = await supabase.rpc(
    "admin_update_reservation_dates",
    {
      p_reservation_id: reservationId,
      p_start_date: startDate,
      p_end_date: endDate
    }
  );

  if (error) {
    formMessage.textContent = `날짜 변경 오류: ${error.message}`;
    formMessage.classList.add("error");
    submitButton.disabled = false;
    startDateInput.disabled = false;
    endDateInput.disabled = false;
    return;
  }

  await loadReservations();
  openReservationDetails(reservationId);

  const refreshedMessage = reservationDetailContent.querySelector(
    "[data-reservation-date-message]"
  );

  if (refreshedMessage) {
    refreshedMessage.textContent = "예약 날짜가 변경되었습니다.";
    refreshedMessage.classList.add("success");
  }
}

function renderParticipants(reservation) {
  const participants = normalizeRelatedRows(reservation.reservation_members);

  if (participants.length === 0) {
    return `
      <p class="admin-detail-empty">
        저장된 참여자 정보가 없습니다.
      </p>
    `;
  }

  return `
    <div class="admin-participant-table-wrap">
      <table class="admin-participant-table">
        <thead>
          <tr>
            <th scope="col">구분</th>
            <th scope="col">이름</th>
            <th scope="col">학번</th>
            <th scope="col">이메일</th>
          </tr>
        </thead>
        <tbody>
          ${participants.map((member, index) => {
            const isRequester =
              String(member.member_email ?? "").toLowerCase() ===
              String(reservation.requester_email ?? "").toLowerCase();

            return `
              <tr>
                <td>${isRequester ? "예약자" : `참여자 ${index + 1}`}</td>
                <td><strong>${escapeHtml(member.member_name || "-")}</strong></td>
                <td>${escapeHtml(member.student_id || "-")}</td>
                <td>${escapeHtml(member.member_email || "-")}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function openReservationDetails(reservationId) {
  const reservation = allReservations.find(
    (item) => String(item.id) === String(reservationId)
  );

  if (!reservation) {
    showMessage("예약 상세정보를 찾지 못했습니다.", true);
    return;
  }

  const effectiveEnd =
    reservation.effective_end_at || reservation.end_at;
  const isDateRange = isDateRangeReservation(reservation);
  const selectedDateCount = isDateRange
    ? getDateKeysInRange(
        getReservationDateKey(reservation),
        getReservationEndDateKey(reservation)
      ).length
    : 0;
  const hasExtension =
    !isDateRange &&
    new Date(effectiveEnd).getTime() >
    new Date(reservation.end_at).getTime();
  const canEditDates = !["cancelled", "completed"].includes(
    reservation.status
  );
  const status = escapeHtml(reservation.status || "unknown");
  const approvalStatus = getApprovalStatusInfo(
    reservation.approval_status ?? "approved"
  );
  const latestReport = getLatestReport(
    reservation.usage_reports
  );
  const reportReviewStatus =
    reservation.usage_report_review_status ??
    latestReport?.review_status ??
    "pending";
  const reportStatus = getReportStatusInfo(reportReviewStatus);
  const participantCount = normalizeRelatedRows(
    reservation.reservation_members
  ).length;
  const reportDownloadName = latestReport
    ? `이용확인서_${sanitizeFilePart(reservation.requester_name)}_` +
      `${getReservationDateKey(reservation)}.` +
      `${getPathExtension(latestReport.file_path)}`
    : "";

  reservationDetailContent.innerHTML = `
    <section class="admin-detail-summary">
      <div>
        ${isDateRange
          ? `
            <span class="admin-detail-date">
              ${escapeHtml(formatReservationDateRange(reservation))}
            </span>
            <strong>
              ${escapeHtml(formatRoomNumber(reservation.room_number))}
              · ${selectedDateCount}일 기간 예약
            </strong>
            <small>선택한 예약 기간 동안 이용</small>
          `
          : `
            <span class="admin-detail-date">
              ${escapeHtml(formatDateDetail(reservation.start_at))}
            </span>
            <strong>
              ${escapeHtml(formatTime(reservation.start_at))}
              <span aria-hidden="true">~</span>
              ${escapeHtml(formatTime(effectiveEnd))}
            </strong>
            <small>
              이용시간 ${escapeHtml(formatDuration(reservation.start_at, effectiveEnd))}
              ${hasExtension ? " · 연장 포함" : ""}
            </small>
          `}
      </div>
      <div class="reservation-status-group">
        <span class="status-badge ${approvalStatus.className}">
          ${escapeHtml(approvalStatus.label)}
        </span>
        ${["completed", "cancelled"].includes(reservation.status)
          ? `
            <span class="status-badge status-${status}">
              ${escapeHtml(getStatusLabel(reservation.status))}
            </span>
          `
          : ""}
      </div>
    </section>

    <section class="admin-detail-section admin-date-edit-section">
      <div class="admin-detail-section-heading">
        <h3>예약 날짜 변경</h3>
        <span>관리자 전용</span>
      </div>
      ${canEditDates
        ? `
          <form
            class="admin-date-edit-form"
            data-reservation-date-form
            data-reservation-id="${escapeHtml(reservation.id)}"
          >
            <div class="admin-date-edit-fields">
              <label>
                <span>시작 날짜</span>
                <input
                  type="date"
                  name="start_date"
                  value="${escapeHtml(getReservationDateKey(reservation))}"
                  required
                >
              </label>
              <span class="admin-date-edit-separator" aria-hidden="true">~</span>
              <label>
                <span>종료 날짜</span>
                <input
                  type="date"
                  name="end_date"
                  value="${escapeHtml(getReservationEndDateKey(reservation))}"
                  required
                >
              </label>
              <button type="submit">날짜 변경 저장</button>
            </div>
            <p class="admin-date-edit-help">
              ${isDateRange
                ? "다른 사용자의 예약과는 겹칠 수 있지만, 같은 예약자의 다른 예약 기간과는 겹칠 수 없습니다."
                : "기존 시간 예약은 시작 날짜와 종료 날짜를 같은 날로 선택해 주세요."}
            </p>
            <p
              class="form-message admin-date-edit-message"
              data-reservation-date-message
              role="status"
              aria-live="polite"
            ></p>
          </form>
        `
        : `
          <p class="admin-detail-empty">
            완료되거나 취소된 예약은 날짜를 변경할 수 없습니다.
          </p>
        `}
    </section>

    <section class="admin-detail-section admin-upload-overview">
      <div class="admin-detail-section-heading">
        <h3>파일 업로드 현황</h3>
        <span>이용확인서 제출 및 승인 상태를 확인합니다.</span>
      </div>
      <div class="admin-upload-status-grid">
        <article class="admin-upload-status-card">
          <div class="admin-upload-status-heading">
            <span>이용확인서</span>
            <span class="status-badge ${reportStatus.className}">
              ${escapeHtml(reportStatus.label)}
            </span>
          </div>
          <strong>${latestReport ? "제출 완료" : "미제출"}</strong>
          <small>
            ${latestReport
              ? `제출 일시 ${escapeHtml(formatDateTime(latestReport.created_at))}`
              : "아직 업로드된 이용확인서가 없습니다."}
          </small>
          <div class="admin-upload-status-actions">
            ${renderReportReviewActions(
              reservation.id,
              reportReviewStatus,
              false
            )}
          </div>
        </article>
      </div>
    </section>

    <section class="admin-detail-section admin-approval-section">
      <div class="admin-detail-section-heading">
      <h3>예약 상태</h3>
        <span class="status-badge ${approvalStatus.className}">
          ${escapeHtml(approvalStatus.label)}
        </span>
      </div>
      ${reservation.approval_note
        ? `<p class="admin-review-note">관리자 메모: ${escapeHtml(reservation.approval_note)}</p>`
        : ""}
      ${
        (reservation.approval_status ?? "approved") === "pending" &&
        reservation.status !== "cancelled"
          ? `
            <div class="admin-actions">
              <button
                type="button"
                class="danger-button"
                data-reservation-id="${escapeHtml(reservation.id)}"
                data-reservation-decision="rejected"
              >예약 거절</button>
              <button
                type="button"
                data-reservation-id="${escapeHtml(reservation.id)}"
                data-reservation-decision="approved"
              >예약 승인</button>
            </div>
          `
          : ""
      }
    </section>

    <section class="admin-detail-section">
      <h3>예약자 정보</h3>
      <dl class="admin-detail-grid">
        ${renderDetailItem("예약자 이름", reservation.requester_name)}
        ${renderDetailItem("이메일", reservation.requester_email)}
        ${renderDetailItem("전화번호", reservation.requester_phone)}
        ${renderDetailItem("학과", reservation.department)}
        ${renderDetailItem("학번", reservation.student_id)}
        ${renderDetailItem(
          "지도교수님",
          formatProfessorName(reservation.graduation_professor)
        )}
        ${renderDetailItem(
          "연구실명",
          formatLaboratoryName(reservation.laboratory_name)
        )}
        ${isDateRange
          ? ""
          : renderDetailItem(
              "사용 인원",
              reservation.headcount == null
                ? "-"
                : `${reservation.headcount}명`
            )}
      </dl>
    </section>

    <section class="admin-detail-section">
      <h3>이용 정보</h3>
      <dl class="admin-detail-grid">
        ${renderDetailItem(
          "사용 호실",
          formatRoomNumber(reservation.room_number)
        )}
        ${renderDetailItem(
          "예약 신청 일시",
          formatDateTime(reservation.created_at)
        )}
        ${renderDetailItem(
          "예약번호",
          String(reservation.id ?? "-"),
          "is-full"
        )}
      </dl>
    </section>

    <section class="admin-detail-section">
      <div class="admin-detail-section-heading">
        <h3>참여자 정보</h3>
        <span>${participantCount}명</span>
      </div>
      ${renderParticipants(reservation)}
    </section>

    <section class="admin-detail-section">
      <div class="admin-detail-section-heading">
        <h3>이용확인서</h3>
        <span class="status-badge ${reportStatus.className}">
          ${escapeHtml(reportStatus.label)}
        </span>
      </div>
      <div class="document-status-pair admin-report-status-pair">
        <div class="document-status-item">
          <span>파일 업로드</span>
          <strong>${latestReport ? "제출 완료" : "미제출"}</strong>
        </div>
        <div class="document-status-item">
          <span>관리자 승인</span>
          <strong>
            <span class="status-badge ${reportStatus.className}">
              ${escapeHtml(reportStatus.label)}
            </span>
          </strong>
        </div>
      </div>
      ${
        latestReport
          ? `
            <div class="admin-report-panel">
              <dl class="admin-detail-grid">
                ${renderDetailItem(
                  "제출 일시",
                  formatDateTime(latestReport.created_at)
                )}
                ${renderDetailItem(
                  "특이사항",
                  latestReport.notes || "없음"
                )}
                ${latestReport.review_note
                  ? renderDetailItem(
                      "관리자 의견",
                      latestReport.review_note,
                      "is-full"
                    )
                  : ""}
              </dl>
              <div class="admin-document-toolbar">
                <button
                  type="button"
                  class="button-secondary"
                  data-download-bucket="usage-reports"
                  data-download-path="${escapeHtml(latestReport.file_path)}"
                  data-download-name="${escapeHtml(reportDownloadName)}"
                  data-file-action="view"
                >이용확인서 보기</button>
                <button
                  type="button"
                  class="button-secondary"
                  data-download-bucket="usage-reports"
                  data-download-path="${escapeHtml(latestReport.file_path)}"
                  data-download-name="${escapeHtml(reportDownloadName)}"
                  data-file-action="download"
                >이용확인서 다운로드</button>
                ${renderReportReviewActions(
                  reservation.id,
                  reportReviewStatus
                )}
              </div>
            </div>
          `
          : `
            <div class="admin-report-panel">
              <p class="admin-detail-empty">제출된 이용확인서가 없습니다.</p>
              <div class="admin-document-toolbar">
                ${renderReportReviewActions(
                  reservation.id,
                  reportReviewStatus
                )}
              </div>
            </div>
          `
      }
    </section>

    <section class="admin-detail-section admin-danger-zone">
      <div class="admin-detail-section-heading">
        <h3>예약 완전 삭제</h3>
        <span>복구할 수 없음</span>
      </div>
      <p>
        예약정보와 연결된 참여자, 날짜별 퇴실 기록, 이용확인서 정보와 파일을 모두 삭제합니다.
      </p>
      <label class="admin-delete-confirmation-field">
        확인 문구
        <input
          type="text"
          autocomplete="off"
          placeholder="삭제"
          data-delete-reservation-confirmation
        >
      </label>
      <button
        type="button"
        class="danger-button admin-delete-reservation-button"
        data-delete-reservation="${escapeHtml(reservation.id)}"
        disabled
      >예약 완전 삭제</button>
      <p
        class="form-message admin-delete-reservation-message"
        data-delete-reservation-message
        role="status"
        aria-live="polite"
      ></p>
    </section>
  `;

  document.body.classList.add("modal-open");

  if (typeof reservationDetailDialog.showModal === "function") {
    reservationDetailDialog.showModal();
  } else {
    reservationDetailDialog.setAttribute("open", "");
  }
}

function closeReservationDetails() {
  if (typeof reservationDetailDialog.close === "function") {
    reservationDetailDialog.close();
  } else {
    reservationDetailDialog.removeAttribute("open");
    document.body.classList.remove("modal-open");
  }
}

function setVisibleMonthToToday() {
  const today = getDateParts();
  visibleYear = today.year;
  visibleMonth = today.month;
}

function moveVisibleMonth(offset) {
  const date = new Date(
    Date.UTC(visibleYear, visibleMonth - 1 + offset, 1)
  );

  visibleYear = date.getUTCFullYear();
  visibleMonth = date.getUTCMonth() + 1;
  renderCalendar();
}

function groupReservationsByDate() {
  const grouped = new Map();

  allReservations
    .filter((reservation) => reservation.status !== "cancelled")
    .sort(
      (first, second) =>
        new Date(first.start_at) - new Date(second.start_at)
    )
    .forEach((reservation) => {
      const dateKeys = isDateRangeReservation(reservation)
        ? getDateKeysInRange(
            getReservationDateKey(reservation),
            getReservationEndDateKey(reservation)
          )
        : [getReservationDateKey(reservation)];

      dateKeys.forEach((dateKey) => {
        if (!grouped.has(dateKey)) {
          grouped.set(dateKey, []);
        }

        grouped.get(dateKey).push(reservation);
      });
    });

  return grouped;
}

function buildDateRangeSegments(firstWeekday, daysInMonth) {
  const monthStartKey = makeDateKey(visibleYear, visibleMonth, 1);
  const monthEndKey = makeDateKey(
    visibleYear,
    visibleMonth,
    daysInMonth
  );
  const segments = [];

  allReservations
    .filter(
      (reservation) =>
        reservation.status !== "cancelled" &&
        isDateRangeReservation(reservation)
    )
    .sort((first, second) => {
      const startDifference =
        new Date(first.start_at) - new Date(second.start_at);

      if (startDifference !== 0) {
        return startDifference;
      }

      return String(first.id).localeCompare(String(second.id));
    })
    .forEach((reservation) => {
      const reservationStartKey = getReservationDateKey(reservation);
      const reservationEndKey = getReservationEndDateKey(reservation);

      if (
        reservationEndKey < monthStartKey ||
        reservationStartKey > monthEndKey
      ) {
        return;
      }

      const visibleStartKey = reservationStartKey < monthStartKey
        ? monthStartKey
        : reservationStartKey;
      const visibleEndKey = reservationEndKey > monthEndKey
        ? monthEndKey
        : reservationEndKey;
      const visibleEndDay = Number(visibleEndKey.slice(8, 10));
      let segmentStartDay = Number(visibleStartKey.slice(8, 10));

      while (segmentStartDay <= visibleEndDay) {
        const startCellIndex = firstWeekday + segmentStartDay - 1;
        const weekIndex = Math.floor(startCellIndex / 7);
        const startColumn = (startCellIndex % 7) + 1;
        const availableColumns = 8 - startColumn;
        const segmentEndDay = Math.min(
          visibleEndDay,
          segmentStartDay + availableColumns - 1
        );
        const endCellIndex = firstWeekday + segmentEndDay - 1;
        const endColumn = (endCellIndex % 7) + 1;
        const segmentStartKey = makeDateKey(
          visibleYear,
          visibleMonth,
          segmentStartDay
        );
        const segmentEndKey = makeDateKey(
          visibleYear,
          visibleMonth,
          segmentEndDay
        );

        segments.push({
          reservation,
          weekIndex,
          startColumn,
          endColumn,
          continuesBefore: segmentStartKey !== reservationStartKey,
          continuesAfter: segmentEndKey !== reservationEndKey,
          lane: 0
        });

        segmentStartDay = segmentEndDay + 1;
      }
    });

  const laneEndsByWeek = new Map();
  const laneCountsByWeek = new Map();

  segments
    .sort((first, second) =>
      first.weekIndex - second.weekIndex ||
      first.startColumn - second.startColumn ||
      second.endColumn - first.endColumn ||
      String(first.reservation.id).localeCompare(
        String(second.reservation.id)
      )
    )
    .forEach((segment) => {
      const laneEnds = laneEndsByWeek.get(segment.weekIndex) ?? [];
      let lane = laneEnds.findIndex(
        (lastColumn) => segment.startColumn > lastColumn
      );

      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(segment.endColumn);
      } else {
        laneEnds[lane] = segment.endColumn;
      }

      segment.lane = lane;
      laneEndsByWeek.set(segment.weekIndex, laneEnds);
      laneCountsByWeek.set(
        segment.weekIndex,
        Math.max(laneCountsByWeek.get(segment.weekIndex) ?? 0, lane + 1)
      );
    });

  return { segments, laneCountsByWeek };
}

function renderDateRangeSegment(segment) {
  const { reservation } = segment;
  const requesterName = reservation.requester_name || "이름 없음";
  const roomLabel = formatRoomNumber(reservation.room_number);
  const rangeLabel = formatReservationDateRange(reservation);
  const classes = ["calendar-range-bar"];

  if (segment.continuesBefore) {
    classes.push("continues-before");
  }

  if (segment.continuesAfter) {
    classes.push("continues-after");
  }

  return `
    <button
      type="button"
      class="${classes.join(" ")}"
      data-reservation-id="${escapeHtml(reservation.id)}"
      style="--range-lane: ${segment.lane}; grid-column: ${segment.startColumn} / span ${segment.endColumn - segment.startColumn + 1}; grid-row: ${segment.weekIndex + 2};"
      aria-label="${escapeHtml(requesterName)} ${escapeHtml(roomLabel)} ${escapeHtml(rangeLabel)} 기간 예약 상세정보 보기"
      title="${escapeHtml(requesterName)} · ${escapeHtml(roomLabel)} · ${escapeHtml(rangeLabel)}"
    >
      <strong>${escapeHtml(requesterName)}</strong>
      <span>${escapeHtml(roomLabel)} · 기간 예약</span>
    </button>
  `;
}

function renderReservation(reservation) {
  const requesterName =
    reservation.requester_name || "이름 없음";
  const isDateRange = isDateRangeReservation(reservation);
  const startTime = formatTime(reservation.start_at);
  const endTime = formatTime(
    reservation.effective_end_at || reservation.end_at
  );
  const approvalStatus = getApprovalStatusInfo(
    reservation.approval_status ?? "approved"
  );
  const roomLabel = formatRoomNumber(reservation.room_number);

  return `
    <button
      type="button"
      class="calendar-reservation-item"
      data-reservation-id="${escapeHtml(reservation.id)}"
      aria-label="${escapeHtml(requesterName)} ${isDateRange ? `${roomLabel} 기간 예약` : `${escapeHtml(startTime)}부터 ${escapeHtml(endTime)}까지`} 상세정보 보기"
    >
      <strong class="calendar-reservation-name">
        ${escapeHtml(requesterName)}
      </strong>
      <span class="calendar-reservation-time">
        ${isDateRange
          ? `<strong class="calendar-start-time">${escapeHtml(roomLabel)} · 기간 예약</strong>`
          : `
            <strong class="calendar-start-time">
              ${escapeHtml(startTime)}
            </strong>
            <span aria-hidden="true">~</span>
            <span>${escapeHtml(endTime)}</span>
          `}
      </span>
      <span class="calendar-approval-status ${approvalStatus.className}">
        ${escapeHtml(approvalStatus.label)}
      </span>
      <span class="calendar-reservation-more">상세 보기</span>
    </button>
  `;
}

function renderCalendar() {
  const reservationsByDate = groupReservationsByDate();
  const firstWeekday = new Date(
    Date.UTC(visibleYear, visibleMonth - 1, 1)
  ).getUTCDay();
  const daysInMonth = new Date(
    Date.UTC(visibleYear, visibleMonth, 0)
  ).getUTCDate();
  const today = getDateParts();
  const todayKey = makeDateKey(
    today.year,
    today.month,
    today.day
  );
  const numberOfWeeks = Math.ceil(
    (firstWeekday + daysInMonth) / 7
  );
  const numberOfCells = numberOfWeeks * 7;
  const calendarCells = [];
  const {
    segments: dateRangeSegments,
    laneCountsByWeek
  } = buildDateRangeSegments(firstWeekday, daysInMonth);

  calendarMonthLabel.textContent =
    `${visibleYear}년 ${visibleMonth}월`;

  WEEKDAY_LABELS.forEach((label, index) => {
    const weekdayClass =
      index === 0
        ? " is-sunday"
        : index === 6
          ? " is-saturday"
          : "";

    calendarCells.push(`
      <div
        class="admin-calendar-weekday${weekdayClass}"
        style="grid-column: ${index + 1}; grid-row: 1;"
      >
        ${label}
      </div>
    `);
  });

  for (let index = 0; index < numberOfCells; index += 1) {
    const day = index - firstWeekday + 1;
    const weekIndex = Math.floor(index / 7);
    const rangeLaneCount = laneCountsByWeek.get(weekIndex) ?? 0;

    if (day < 1 || day > daysInMonth) {
      calendarCells.push(`
        <div
          class="admin-calendar-day is-outside-month"
          style="--range-lanes: ${rangeLaneCount}; grid-column: ${(index % 7) + 1}; grid-row: ${weekIndex + 2};"
          aria-hidden="true"
        ></div>
      `);
      continue;
    }

    const dateKey = makeDateKey(
      visibleYear,
      visibleMonth,
      day
    );
    const dayReservations =
      reservationsByDate.get(dateKey) ?? [];
    const weekday = new Date(
      Date.UTC(visibleYear, visibleMonth - 1, day)
    ).getUTCDay();
    const dayClasses = ["admin-calendar-day"];

    if (dateKey === todayKey) {
      dayClasses.push("is-today");
    }

    if (weekday === 0 || weekday === 6) {
      dayClasses.push("is-weekend");
    }

    calendarCells.push(`
      <section
        class="${dayClasses.join(" ")}"
        style="--range-lanes: ${rangeLaneCount}; grid-column: ${(index % 7) + 1}; grid-row: ${weekIndex + 2};"
        aria-label="${visibleYear}년 ${visibleMonth}월 ${day}일, 예약 ${dayReservations.length}건"
      >
        <div class="admin-calendar-date">
          <span>${day}</span>
          ${dateKey === todayKey ? "<small>오늘</small>" : ""}
        </div>
        <div class="calendar-reservation-list">
          ${dayReservations
            .filter((reservation) => !isDateRangeReservation(reservation))
            .map(renderReservation)
            .join("")}
        </div>
      </section>
    `);
  }

  calendarCells.push(
    dateRangeSegments.map(renderDateRangeSegment).join("")
  );

  calendar.innerHTML = calendarCells.join("");
}

async function loadReservations() {
  showMessage("예약 현황을 불러오는 중입니다.");

  const { data, error } = await supabase
    .from("reservations")
    .select(`
      *,
      reservation_members(*),
      usage_reports(*)
    `)
    .order("start_at", { ascending: true });

  if (error) {
    showMessage(
      `예약 현황을 불러오지 못했습니다: ${error.message}`,
      true
    );
    return;
  }

  allReservations = data ?? [];
  renderCalendar();
  showMessage("");
}

async function initialize() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return;
    }

    const permission = await checkApproved(user.id);

    if (permission.role !== "admin") {
      alert("관리자만 접근할 수 있습니다.");
      window.location.href = "./reservation.html";
      return;
    }

    setVisibleMonthToToday();
    await loadReservations();
  } catch (error) {
    showMessage(
      `관리자 확인 오류: ${error.message}`,
      true
    );
  }
}

initialize();
