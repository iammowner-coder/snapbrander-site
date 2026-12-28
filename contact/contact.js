// 회사 이메일. 바꾸면 Contact 페이지에 반영된다
const CONTACT_EMAIL = "wavelander@naver.com";

if (CONTACT_EMAIL) {
  const link = document.getElementById("mail-link");
  link.textContent = CONTACT_EMAIL;
  link.href = `mailto:${CONTACT_EMAIL}`;
  document.getElementById("mail-line").hidden = false;
}

const form = document.getElementById("contact-form");
const msg = document.getElementById("form-msg");
let topic = new URLSearchParams(location.search).get("topic") || "";
const PREFILL = { lookbook: "룩북 상담 문의: ", brochure: "서비스 소개서를 이메일로 보내 주세요.", marketing: "마케팅 상담 요청: ", hospital: "병원 마케팅 상담 요청: ", local: "오프라인 매장 마케팅 상담 요청: ", meet: "더 많은 손님을 만나고 싶어요: ", visit: "궁금해서 들어오게 하고 싶어요: ", buy: "구매까지 잇고 싶어요: ", again: "손님이 다시 찾게 하고 싶어요: " };
if (PREFILL[topic]) form.message.value = PREFILL[topic];
// 문의 유형 버튼: 누르면 상담 내용 첫 줄과 안내 문구가 바뀐다
const TOPICS = [["brochure", "서비스 소개서"], ["lookbook", "룩북 패키지"], ["marketing", "마케팅 상담"], ["", "기타 문의"]];
const chips = document.getElementById("topicChips");
function setTopic(next) {
  const cur = form.message.value.trim();
  const known = Object.values(PREFILL).map((v) => v.trim());
  if (!cur || known.includes(cur)) form.message.value = PREFILL[next] || "";
  topic = next;
  document.getElementById("contact-intro").hidden = topic === "lookbook";
  document.getElementById("lookbook-intro").hidden = topic !== "lookbook";
  if (chips) chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.topic === topic)));
}
if (chips) {
  chips.innerHTML = TOPICS.map(([k, name]) => `<button type="button" data-topic="${k}" aria-pressed="false">${name}</button>`).join("");
  chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setTopic(b.dataset.topic); });
}
setTopic(topic);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = new FormData(form);
  if (!data.get("brand") || !data.get("email") || !form.email.checkValidity() || !data.get("message").trim()) {
    msg.textContent = "브랜드명, 이메일, 상담 내용을 확인해 주세요.";
    return;
  }
  if (!data.get("consent")) {
    msg.textContent = "개인정보 수집·이용에 동의해 주세요.";
    return;
  }
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  msg.textContent = "보내는 중…";
  try {
    await TB_API.post({ action: "inquiry", inquiry: { ...Object.fromEntries(data), package: topic } });
    form.reset();
    msg.textContent = "상담 신청이 접수되었습니다. 곧 연락드리겠습니다.";
  } catch (err) {
    msg.textContent = `전송에 실패했습니다. ${err.message}`;
  }
  button.disabled = false;
});
