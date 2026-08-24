function cleanHeaderValue(value) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function mountContactForm() {
  const form = document.querySelector("[data-contact-form]");
  if (!form || form.dataset.bound) return;
  form.dataset.bound = "true";
  form.setAttribute("hx-boost", "false");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const feedback = form.querySelector("[data-form-feedback]");
    if (!form.reportValidity()) {
      if (feedback) feedback.textContent = "Review the marked fields before continuing.";
      return;
    }

    const data = new FormData(form);
    const name = cleanHeaderValue(String(data.get("name") || ""));
    const email = cleanHeaderValue(String(data.get("email") || ""));
    const organization = cleanHeaderValue(String(data.get("organization") || ""));
    const message = String(data.get("message") || "").trim();
    const recipient = form.action.replace(/^mailto:/, "");
    const subject = `Field inquiry — ${organization || name}`;
    const body = [
      message,
      "",
      "—",
      `Name: ${name}`,
      `Email: ${email}`,
      `Organization: ${organization || "Not specified"}`,
    ].join("\n");

    if (feedback) feedback.textContent = "Opening your email application…";
    window.location.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}
