let currentUser = null;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const euro = (n) => `${Number(n || 0).toFixed(2)} €`;

const REPAIR_DEFAULTS = {
    1: 3.44,
    2: 4.44,
    3: 3.54,
    4: 3.85,
    5: 3.35,
    6: 3.45,
    7: 4.42,
    8: 3.53,
    9: 3.67,
    10: 2.99,
    11: 3.44,
    12: 4.42,
    13: 3.53,
    14: 3.67,
    15: 2.99,
    16: 4.25,
    17: 4.45,
    18: 3.56,
    19: 3.76,
    20: 4.23,
    21: 4.46,
    22: 3.53,
    23: 3.74,
    24: 4.78,
    25: 3.63,
    26: 7.15,
};

const months = [];
for (let y = 2026; y <= 2035; y++) {
    const mlist = [
        "Януари",
        "Февруари",
        "Март",
        "Април",
        "Май",
        "Юни",
        "Юли",
        "Август",
        "Септември",
        "Октомври",
        "Ноември",
        "Декември",
    ];
    for (const m of mlist) {
        if (
            y === 2026 &&
            ["Януари", "Февруари", "Март", "Април", "Май"].includes(m)
        )
            continue;
        months.push(`${m} ${y}`);
    }
}

document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
        document
            .querySelectorAll(".tab,.page")
            .forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(btn.dataset.page).classList.add("active");
        refreshAll();
    });
});

function fillMonths() {
    ["expense_month", "pay_month"].forEach((id) => {
        document.getElementById(id).innerHTML = months
            .map((m) => `<option>${m}</option>`)
            .join("");
    });
}

function previousMonthName(month) {
    const idx = months.indexOf(month);
    return idx > 0 ? months[idx - 1] : null;
}

async function login() {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;
    if (!email || !password) {
        document.getElementById("authMsg").textContent =
            "Въведи имейл и парола.";
        return;
    }
    const { data, error } = await sb.auth.signInWithPassword({
        email,
        password,
    });
    if (error) {
        document.getElementById("authMsg").textContent = error.message;
        return;
    }
    currentUser = data.user;
    await afterLogin();
}

async function logout() {
    await sb.auth.signOut();
    currentUser = null;
    document.getElementById("authPage").classList.remove("hidden");
    document.getElementById("appPage").classList.add("hidden");
}

async function afterLogin() {
    document.getElementById("authPage").classList.add("hidden");
    document.getElementById("appPage").classList.remove("hidden");
    await ensureSettings();
    await seedApartments(false);
    await refreshAll();
}

async function initAuth() {
    fillMonths();
    document.getElementById("pay_date").value = new Date()
        .toISOString()
        .slice(0, 10);
    const { data } = await sb.auth.getSession();
    if (data.session?.user) {
        currentUser = data.session.user;
        await afterLogin();
    }
}
initAuth();

async function ensureSettings() {
    const { data } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();
    if (!data) {
        await sb.from("settings").insert({
            user_id: currentUser.id,
            building_name: "Вход",
            address: "",
            manager: "",
            cashier: "",
            cleaner_per_person: 1,
            elevator_per_person: 1,
        });
    }
}

async function loadSettings() {
    const { data } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();
    if (!data) return;
    [
        "building_name",
        "address",
        "manager",
        "cashier",
        "cleaner_per_person",
        "elevator_per_person",
    ].forEach((k) => {
        const el = document.getElementById(k);
        if (el) el.value = data[k] ?? "";
    });
}

async function saveSettings() {
    const payload = {
        building_name: document.getElementById("building_name").value,
        address: document.getElementById("address").value,
        manager: document.getElementById("manager").value,
        cashier: document.getElementById("cashier").value,
        cleaner_per_person: Number(
            document.getElementById("cleaner_per_person").value || 0,
        ),
        elevator_per_person: Number(
            document.getElementById("elevator_per_person").value || 0,
        ),
    };
    await sb.from("settings").update(payload).eq("user_id", currentUser.id);
    alert("Настройките са запазени.");
    await refreshAll();
}

async function seedApartments(showAlert = true) {
    const { data: existing } = await sb
        .from("apartments")
        .select("apartment_no")
        .eq("user_id", currentUser.id);
    const existingNos = new Set(
        (existing || []).map((a) => Number(a.apartment_no)),
    );
    const rows = [];
    for (let i = 1; i <= 26; i++) {
        if (!existingNos.has(i)) {
            rows.push({
                user_id: currentUser.id,
                apartment_no: i,
                floor: Math.ceil(i / 4),
                owner: "",
                phone: "",
                residents: 0,
                square_meters: 0,
                repair_fee: REPAIR_DEFAULTS[i] || 0,
                active: true,
            });
        }
    }
    if (rows.length) {
        await sb.from("apartments").insert(rows);
    }
    if (showAlert) {
        alert(
            rows.length
                ? `Добавени са липсващите апартаменти: ${rows.map((r) => r.apartment_no).join(", ")}`
                : "Всички 26 апартамента са налични.",
        );
    }
    await refreshAll();
}

async function fillRepairDefaults() {
    if (
        !confirm(
            "Да заредя ли фонд ремонт от старата книга за ап. 1–26? Това ще промени стойностите в колоната „Фонд ремонт“.",
        )
    )
        return;
    const { data } = await sb
        .from("apartments")
        .select("*")
        .eq("user_id", currentUser.id);
    for (const a of data || []) {
        await sb
            .from("apartments")
            .update({
                repair_fee: REPAIR_DEFAULTS[Number(a.apartment_no)] || 0,
            })
            .eq("id", a.id)
            .eq("user_id", currentUser.id);
    }
    alert("Фонд ремонт е зареден.");
    await refreshAll();
}

async function loadApartments() {
    const { data } = await sb
        .from("apartments")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("apartment_no", { ascending: true });
    const table = document.getElementById("apartmentsTable");
    table.innerHTML =
        `<tr><th>Ап.</th><th>Етаж</th><th>Собственик</th><th>Телефон</th><th>Живущи</th><th>Фонд ремонт</th><th>Активен</th></tr>` +
        (data || [])
            .map(
                (a) => `<tr>
    <td class="apt-no">${a.apartment_no}</td>
    <td><input data-id="${a.id}" data-field="floor" type="number" value="${a.floor ?? ""}"></td>
    <td><input data-id="${a.id}" data-field="owner" value="${a.owner ?? ""}"></td>
    <td><input data-id="${a.id}" data-field="phone" value="${a.phone ?? ""}"></td>
    <td><input data-id="${a.id}" data-field="residents" type="number" value="${a.residents ?? 0}"></td>
    <td><input data-id="${a.id}" data-field="repair_fee" type="number" step="0.01" value="${a.repair_fee ?? 0}"></td>
    <td><select data-id="${a.id}" data-field="active"><option ${a.active ? "selected" : ""}>Да</option><option ${!a.active ? "selected" : ""}>Не</option></select></td>
  </tr>`,
            )
            .join("");

    document.getElementById("pay_apartment").innerHTML = (data || [])
        .filter((a) => a.active)
        .map(
            (a) =>
                `<option value="${a.id}">Ап. ${a.apartment_no} - ${a.owner || ""}</option>`,
        )
        .join("");
}

async function saveAllApartments() {
    const fieldsById = {};
    document
        .querySelectorAll("#apartmentsTable input, #apartmentsTable select")
        .forEach((el) => {
            const id = el.dataset.id;
            const field = el.dataset.field;
            if (!id || !field) return;
            if (!fieldsById[id]) fieldsById[id] = {};
            if (field === "active") fieldsById[id][field] = el.value === "Да";
            else if (["floor", "residents", "repair_fee"].includes(field))
                fieldsById[id][field] = Number(el.value || 0);
            else fieldsById[id][field] = el.value;
        });

    for (const [id, payload] of Object.entries(fieldsById)) {
        await sb
            .from("apartments")
            .update(payload)
            .eq("id", id)
            .eq("user_id", currentUser.id);
    }
    alert("Всички апартаменти са запазени.");
    await refreshAll();
}

async function saveMonthlyExpense() {
    const payload = {
        user_id: currentUser.id,
        month: document.getElementById("expense_month").value,
        stairs_power_total: Number(
            document.getElementById("stairs_power_total").value || 0,
        ),
        elevator_power_total: Number(
            document.getElementById("elevator_power_total").value || 0,
        ),
    };
    await sb
        .from("monthly_expenses")
        .upsert(payload, { onConflict: "user_id,month" });
    alert("Месечните сметки са запазени.");
    await refreshAll();
}

async function loadExpenses() {
    const { data } = await sb
        .from("monthly_expenses")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });
    document.getElementById("expensesTable").innerHTML =
        `<tr><th>Месец</th><th>Ток стълбище</th><th>Ток асансьор</th></tr>` +
        (data || [])
            .map(
                (e) =>
                    `<tr><td>${e.month}</td><td>${euro(e.stairs_power_total)}</td><td>${euro(e.elevator_power_total)}</td></tr>`,
            )
            .join("");
}

async function generateCharges() {
    const month = document.getElementById("expense_month").value;
    if (
        !confirm(
            `Сигурни ли сте, че искате да генерирате/обновите задължения за ${month}?`,
        )
    )
        return;

    const { data: expLock } = await sb
        .from("monthly_expenses")
        .select("locked")
        .eq("user_id", currentUser.id)
        .eq("month", month)
        .maybeSingle();
    if (expLock?.locked) {
        alert("Този месец е заключен и не може да се обновява.");
        return;
    }

    const { data: settings } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .single();
    const { data: apartments } = await sb
        .from("apartments")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("active", true)
        .order("apartment_no", { ascending: true });
    const { data: exp } = await sb
        .from("monthly_expenses")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("month", month)
        .maybeSingle();
    const { data: existingCurrent } = await sb
        .from("charges")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("month", month);
    const existingMap = new Map(
        (existingCurrent || []).map((c) => [c.apartment_id, c]),
    );

    const prevMonth = previousMonthName(month);
    let prevMap = new Map();
    let previousMonthExists = false;
    if (prevMonth) {
        const { data: prevRows } = await sb
            .from("charges_view")
            .select("*")
            .eq("user_id", currentUser.id)
            .eq("month", prevMonth);
        previousMonthExists = (prevRows || []).length > 0;
        prevMap = new Map(
            (prevRows || []).map((r) => [
                r.apartment_id,
                Number(r.remaining || 0),
            ]),
        );
    }

    const stairsTotal = Number(exp?.stairs_power_total || 0);
    const elevatorPowerTotal = Number(exp?.elevator_power_total || 0);
    const totalResidents = (apartments || []).reduce(
        (s, a) => s + Number(a.residents || 0),
        0,
    );
    const elevatorPowerResidents = (apartments || [])
        .filter((a) => Number(a.apartment_no) > 5)
        .reduce((s, a) => s + Number(a.residents || 0), 0);

    for (const a of apartments || []) {
        const residents = Number(a.residents || 0);
        const cleaner = residents * Number(settings.cleaner_per_person || 0);
        const elevator_fee =
            residents * Number(settings.elevator_per_person || 0);
        const repair_fund = Number(a.repair_fee || 0);
        const stairs_power = totalResidents
            ? (stairsTotal * residents) / totalResidents
            : 0;
        const elevator_power =
            Number(a.apartment_no) <= 5
                ? 0
                : elevatorPowerResidents
                  ? (elevatorPowerTotal * residents) / elevatorPowerResidents
                  : 0;
        const old_debt = previousMonthExists
            ? Number(prevMap.get(a.id) || 0)
            : Number(existingMap.get(a.id)?.old_debt || 0);

        await sb.from("charges").upsert(
            {
                user_id: currentUser.id,
                month,
                apartment_id: a.id,
                cleaner,
                elevator_fee,
                stairs_power,
                elevator_power,
                repair_fund,
                old_debt,
            },
            { onConflict: "user_id,month,apartment_id" },
        );
    }
    alert(
        "Задълженията са генерирани/обновени. Старите задължения са прехвърлени автоматично от предишния месец, ако има такъв.",
    );
    await refreshAll();
}

async function updateOldDebt(id, value) {
    await sb
        .from("charges")
        .update({ old_debt: Number(value || 0) })
        .eq("id", id)
        .eq("user_id", currentUser.id);
    await refreshAll();
}

async function loadCharges() {
    const { data } = await sb
        .from("charges_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("month")
        .order("apartment_no", { ascending: true });
    document.getElementById("chargesTable").innerHTML =
        `<tr><th>Месец</th><th>Ап.</th><th>Собственик</th><th>Чистачка</th><th>Такса асансьор</th><th>Ток стълбище</th><th>Ток асансьор</th><th>Фонд ремонт</th><th>Стари</th><th>Общо</th><th>Платено</th><th>Остатък</th><th>Статус</th></tr>` +
        (data || [])
            .map((r) => {
                const cls =
                    r.status === "Платено"
                        ? "paid"
                        : r.status === "Частично"
                          ? "partial"
                          : "debt";
                const rowCls =
                    r.status === "Платено"
                        ? ""
                        : r.status === "Частично"
                          ? "debtor-row-low"
                          : "debtor-row-high";
                return `<tr class="${rowCls}">
      <td>${r.month}</td><td class="apt-no">${r.apartment_no}</td><td>${r.owner || ""}</td>
      <td>${euro(r.cleaner)}</td><td>${euro(r.elevator_fee)}</td><td>${euro(r.stairs_power)}</td><td>${euro(r.elevator_power)}</td><td>${euro(r.repair_fund)}</td>
      <td><input type="number" step="0.01" value="${r.old_debt || 0}" onchange="updateOldDebt('${r.id}', this.value)"></td>
      <td><b>${euro(r.total)}</b></td><td>${euro(r.paid)}</td><td>${euro(r.remaining)}</td><td><span class="${cls}">${r.status}</span></td>
    </tr>`;
            })
            .join("");
}

async function nextReceiptNo() {
    const year = new Date().getFullYear();
    const { count } = await sb
        .from("payments")
        .select("*", { count: "exact", head: true })
        .eq("user_id", currentUser.id);
    return `${year}-${String((count || 0) + 1).padStart(4, "0")}`;
}

async function addPayment() {
    const amount = Number(document.getElementById("pay_amount").value || 0);
    if (!amount) {
        alert("Въведи сума.");
        return;
    }
    const receipt_no = await nextReceiptNo();
    await sb.from("payments").insert({
        user_id: currentUser.id,
        receipt_no,
        pay_date:
            document.getElementById("pay_date").value ||
            new Date().toISOString().slice(0, 10),
        apartment_id: document.getElementById("pay_apartment").value,
        month: document.getElementById("pay_month").value,
        amount,
        note: document.getElementById("pay_note").value,
    });
    document.getElementById("pay_amount").value = "";
    document.getElementById("pay_note").value = "";
    await refreshAll();
}

async function loadPayments() {
    const { data } = await sb
        .from("payments_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });
    document.getElementById("paymentsTable").innerHTML =
        `<tr><th>Разписка</th><th>Дата</th><th>Ап.</th><th>Собственик</th><th>Месец</th><th>Сума</th><th>Статус</th><th>Бележка</th><th>Действие</th></tr>` +
        (data || [])
            .map((p) => {
                const cancelled = p.cancelled ? true : false;
                return `<tr class="${cancelled ? "cancelled-row" : ""}">
      <td><b>${p.receipt_no}</b></td>
      <td>${p.pay_date}</td>
      <td>${p.apartment_no}</td>
      <td>${p.owner || ""}</td>
      <td>${p.month}</td>
      <td><b>${euro(p.amount)}</b></td>
      <td>${cancelled ? '<span class="cancelled-badge">Анулирано</span>' : '<span class="paid">Активно</span>'}</td>
      <td>${p.note || ""}${p.cancel_reason ? `<br><small>Причина: ${p.cancel_reason}</small>` : ""}</td>
      <td>${cancelled ? "—" : `<button class="danger" onclick="cancelPayment('${p.id}')">Анулирай</button>`}</td>
    </tr>`;
            })
            .join("");
    document.getElementById("receiptSelect").innerHTML = (data || [])
        .map(
            (p) =>
                `<option value="${p.id}">${p.receipt_no} - Ап. ${p.apartment_no} - ${euro(p.amount)}${p.cancelled ? " - АНУЛИРАНО" : ""}</option>`,
        )
        .join("");
}

async function cancelPayment(id) {
    const reason = prompt("Причина за анулиране:");
    if (reason === null) return;
    if (
        !confirm(
            "Сигурни ли сте? Плащането няма да се брои към платената сума, но ще остане в историята.",
        )
    )
        return;
    await sb
        .from("payments")
        .update({
            cancelled: true,
            cancel_reason: reason || "Без посочена причина",
            cancelled_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("user_id", currentUser.id);
    await refreshAll();
}

async function loadDebtors() {
    const { data } = await sb
        .from("charges_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .gt("remaining", 0)
        .order("remaining", { ascending: false });
    document.getElementById("debtorsTable").innerHTML =
        `<tr><th>Ап.</th><th>Собственик</th><th>Телефон</th><th>Месец</th><th>Дълг</th></tr>` +
        (data || [])
            .map((d) => {
                const cls =
                    Number(d.remaining) >= 20
                        ? "debtor-row-high"
                        : "debtor-row-low";
                return `<tr class="${cls}"><td class="apt-no">${d.apartment_no}</td><td>${d.owner || ""}</td><td>${d.phone || ""}</td><td>${d.month}</td><td><b>${euro(d.remaining)}</b></td></tr>`;
            })
            .join("");
}

async function loadReports() {
    const { data } = await sb
        .from("charges_view")
        .select("*")
        .eq("user_id", currentUser.id);
    const charged = (data || []).reduce((s, r) => s + Number(r.total || 0), 0);
    const paid = (data || []).reduce((s, r) => s + Number(r.paid || 0), 0);
    const debt = (data || []).reduce((s, r) => s + Number(r.remaining || 0), 0);
    const repair = (data || []).reduce(
        (s, r) => s + Number(r.repair_fund || 0),
        0,
    );
    const debtorCount = new Set(
        (data || [])
            .filter((r) => Number(r.remaining || 0) > 0)
            .map((r) => r.apartment_id),
    ).size;

    const pairs = [
        ["kpi_charged", charged],
        ["kpi_paid", paid],
        ["kpi_debt", debt],
        ["kpi_balance", paid],
        ["kpi_repair", repair],
        ["dash_charged", charged],
        ["dash_paid", paid],
        ["dash_debt", debt],
        ["dash_balance", paid],
        ["dash_repair", repair],
    ];
    pairs.forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = euro(val);
    });
    const d = document.getElementById("dash_debtors");
    if (d) d.textContent = debtorCount;

    renderRepairReport(data || []);
}

function renderRepairReport(rows) {
    const byMonth = {};
    rows.forEach((r) => {
        if (!byMonth[r.month])
            byMonth[r.month] = { charged: 0, paid: 0, debt: 0 };
        byMonth[r.month].charged += Number(r.repair_fund || 0);
        const total = Number(r.total || 0);
        const paid = Number(r.paid || 0);
        const repair = Number(r.repair_fund || 0);
        const repairPaid = total
            ? Math.min(repair, paid * (repair / total))
            : 0;
        byMonth[r.month].paid += repairPaid;
        byMonth[r.month].debt += Math.max(repair - repairPaid, 0);
    });
    const table = document.getElementById("repairReportTable");
    if (!table) return;
    table.innerHTML =
        `<tr><th>Месец</th><th>Начислен фонд</th><th>Ориентировъчно събран</th><th>Остатък</th></tr>` +
        Object.entries(byMonth)
            .map(
                ([m, v]) =>
                    `<tr><td>${m}</td><td><b>${euro(v.charged)}</b></td><td>${euro(v.paid)}</td><td>${euro(v.debt)}</td></tr>`,
            )
            .join("");
}

async function generateMeetingReport() {
    const { data: settings } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .single();
    const { data: rows } = await sb
        .from("charges_view")
        .select("*")
        .eq("user_id", currentUser.id);
    const charged = (rows || []).reduce((s, r) => s + Number(r.total || 0), 0);
    const paid = (rows || []).reduce((s, r) => s + Number(r.paid || 0), 0);
    const debt = (rows || []).reduce((s, r) => s + Number(r.remaining || 0), 0);
    const repair = (rows || []).reduce(
        (s, r) => s + Number(r.repair_fund || 0),
        0,
    );
    const debtors =
        (rows || [])
            .filter((r) => Number(r.remaining || 0) > 0)
            .map(
                (r) =>
                    `Ап. ${r.apartment_no} | ${r.owner || ""} | ${r.month} | Дълг: ${euro(r.remaining)}`,
            )
            .join("\\n") || "Няма длъжници.";

    const txt =
        `ОТЧЕТ ЗА ОБЩО СЪБРАНИЕ\\n\\n` +
        `Вход: ${settings?.building_name || ""}\\n` +
        `Адрес: ${settings?.address || ""}\\n` +
        `Домоуправител: ${settings?.manager || ""}\\n` +
        `Касиер: ${settings?.cashier || ""}\\n` +
        `Дата на генериране: ${new Date().toLocaleString("bg-BG")}\\n\\n` +
        `ОБЩИ СУМИ\\n` +
        `Общо начислено: ${euro(charged)}\\n` +
        `Общо събрано: ${euro(paid)}\\n` +
        `Просрочени суми: ${euro(debt)}\\n` +
        `Наличност: ${euro(paid)}\\n` +
        `Начислен фонд ремонт: ${euro(repair)}\\n\\n` +
        `ДЛЪЖНИЦИ\\n${debtors}\\n`;

    document.getElementById("meetingReport").textContent = txt;
}

async function renderReceipt() {
    const id = document.getElementById("receiptSelect").value;
    if (!id) {
        document.getElementById("receiptBox").innerHTML =
            "<p>Няма плащания.</p>";
        return;
    }
    const { data: p } = await sb
        .from("payments_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("id", id)
        .single();
    const { data: s } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .single();

    document.getElementById("receiptBox").innerHTML =
        `<div class="receipt-paper">
    <div class="receipt-head">
      <h3>${s?.building_name || "Етажна собственост"}</h3>
      <p>${s?.address || ""}</p>
      <p>Домоуправител: ${s?.manager || ""}</p>
      <p>Касиер: ${s?.cashier || ""}</p>
    </div>

    <div class="receipt-title">РАЗПИСКА${p.cancelled ? " - АНУЛИРАНА" : ""}</div>

    <div class="receipt-grid">
      <div class="receipt-line"><b>Разписка №:</b> ${p.receipt_no}</div>
      <div class="receipt-line"><b>Дата:</b> ${p.pay_date}</div>
      <div class="receipt-line"><b>Апартамент:</b> ${p.apartment_no}</div>
      <div class="receipt-line"><b>Собственик:</b> ${p.owner || ""}</div>
      <div class="receipt-line"><b>Период:</b> ${p.month}</div>
      <div class="receipt-line"><b>Телефон:</b> ${p.phone || ""}</div>
    </div>

    <div class="amount-box">Получена сума: ${euro(p.amount)}</div>

    <p><b>Бележка:</b> ${p.note || "—"}</p>
    ${p.cancelled ? `<p><b>Анулирана:</b> ${p.cancel_reason || ""}</p>` : ""}

    <div class="signatures">
      <div class="sign-box">Подпис касиер</div>
      <div class="sign-box">Подпис собственик</div>
    </div>
  </div>`;
}

async function exportTxt() {
    const { data: settings } = await sb
        .from("settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .single();
    const { data: apartments } = await sb
        .from("apartments")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("apartment_no", { ascending: true });
    const { data: charges } = await sb
        .from("charges_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("month")
        .order("apartment_no", { ascending: true });
    const { data: payments } = await sb
        .from("payments_view")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at");

    let txt = `ДОМОУПРАВИТЕЛ WEB PRO - АРХИВ\n`;
    txt += `Дата на експорт: ${new Date().toLocaleString("bg-BG")}\n\n`;
    txt += `ВХОД\nИме: ${settings?.building_name || ""}\nАдрес: ${settings?.address || ""}\nДомоуправител: ${settings?.manager || ""}\nКасиер: ${settings?.cashier || ""}\n\n`;
    txt += `АПАРТАМЕНТИ\n`;
    (apartments || []).forEach(
        (a) =>
            (txt += `Ап. ${a.apartment_no} | Етаж ${a.floor || ""} | ${a.owner || ""} | Тел: ${a.phone || ""} | Живущи: ${a.residents || 0} | Фонд ремонт: ${euro(a.repair_fee || 0)}\n`),
    );
    txt += `\nЗАДЪЛЖЕНИЯ\n`;
    (charges || []).forEach(
        (c) =>
            (txt += `${c.month} | Ап. ${c.apartment_no} | ${c.owner || ""} | Общо: ${euro(c.total)} | Платено: ${euro(c.paid)} | Остатък: ${euro(c.remaining)} | ${c.status}\n`),
    );
    txt += `\nПЛАЩАНИЯ\n`;
    (payments || []).forEach(
        (p) =>
            (txt += `Разписка ${p.receipt_no} | ${p.pay_date} | Ап. ${p.apartment_no} | ${p.owner || ""} | ${p.month} | ${euro(p.amount)} | ${p.cancelled ? "АНУЛИРАНО" : "АКТИВНО"} | ${p.note || ""}${p.cancel_reason ? " | Причина: " + p.cancel_reason : ""}\n`),
    );

    const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `domoupravitel-arhiv-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
}

async function refreshAll() {
    await loadSettings();
    await loadApartments();
    await loadExpenses();
    await loadCharges();
    await loadPayments();
    await loadDebtors();
    await loadReports();
    await renderReceipt();
}
