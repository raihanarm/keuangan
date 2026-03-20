// === State ===
let currentStep = 1;
const PRESET_COLORS = ['#dc2626', '#ea580c', '#f59e0b', '#0caa41', '#0891b2', '#2563eb', '#7c3aed', '#ec4899'];

// === Format helpers ===
function formatIDR(num) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(num);
}

function formatNumber(num) {
    if (!num && num !== 0) return '';
    return new Intl.NumberFormat('en-US').format(num);
}

function parseAmount(str) {
    if (!str) return 0;
    return parseInt(str.replace(/[^0-9]/g, ''), 10) || 0;
}

// Format number input as user types
function setupMoneyInput(input) {
    input.addEventListener('input', function () {
        const raw = this.value.replace(/[^0-9]/g, '');
        const num = parseInt(raw, 10);
        if (isNaN(num) || raw === '') {
            this.value = '';
            this.dataset.rawValue = '0';
        } else {
            this.value = formatNumber(num);
            this.dataset.rawValue = String(num);
        }
    });
    // Set initial value if present
    if (input.value && input.value !== '0') {
        const num = parseInt(input.value.replace(/[^0-9]/g, ''), 10);
        if (!isNaN(num) && num > 0) {
            input.dataset.rawValue = String(num);
            input.value = formatNumber(num);
        } else {
            input.dataset.rawValue = '0';
        }
    } else {
        input.dataset.rawValue = '0';
    }
}

function getMoneyValue(input) {
    return parseInt(input.dataset.rawValue, 10) || 0;
}

// Color swatch picker
function createColorPicker(selectedColor, className) {
    const wrapper = document.createElement('div');
    wrapper.className = 'color-picker';
    wrapper.innerHTML = PRESET_COLORS.map(c =>
        `<button type="button" class="color-swatch ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}" onclick="selectColor(this, '${className}')"></button>`
    ).join('');
    return wrapper.outerHTML;
}

function selectColor(el, className) {
    const picker = el.closest('.color-picker');
    picker.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
    el.classList.add('selected');
}

function getSelectedColor(row, className) {
    const selected = row.querySelector('.color-picker .color-swatch.selected');
    return selected ? selected.dataset.color : PRESET_COLORS[0];
}

// === Screen management ===
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// === Init ===
document.addEventListener('DOMContentLoaded', async () => {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('snapshot-date').value = today;

    if (API.isLoggedIn()) {
        await checkOnboardingStatus();
    } else {
        showScreen('login-screen');
    }

    document.getElementById('login-form').addEventListener('submit', handleLogin);
    addAccountRow('BCA Savings', '', PRESET_COLORS[3]);
});

// === Login ===
async function handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const errorEl = document.getElementById('login-error');
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    btn.classList.add('loading');
    errorEl.classList.add('hidden');

    try {
        await API.login(email, password);
        await checkOnboardingStatus();
    } catch (err) {
        errorEl.textContent = err.message;
        errorEl.classList.remove('hidden');
    } finally {
        btn.classList.remove('loading');
    }
}

// === Check if onboarding is done ===
async function checkOnboardingStatus() {
    try {
        const result = await API.list('opening_balance', { perPage: 1 });
        if (result.totalItems > 0) {
            showScreen('dashboard-screen');
            loadDashboard();
        } else {
            showScreen('onboarding-screen');
        }
    } catch (err) {
        API.logout();
        showScreen('login-screen');
    }
}

// === Onboarding Steps ===
function goToStep(step) {
    if (step > currentStep) {
        if (!validateStep(currentStep)) return;
    }

    currentStep = step;

    document.querySelectorAll('.step-dot').forEach(dot => {
        const dotStep = parseInt(dot.dataset.step);
        dot.classList.remove('active', 'completed');
        if (dotStep === step) dot.classList.add('active');
        if (dotStep < step) dot.classList.add('completed');
    });

    document.querySelectorAll('.onboarding-step').forEach(s => s.classList.remove('active'));
    document.getElementById(`step-${step}`).classList.add('active');

    if (step === 5) buildReview();
    window.scrollTo(0, 0);
}

function validateStep(step) {
    if (step === 2) {
        const date = document.getElementById('snapshot-date').value;
        if (!date) {
            alert('Please set a snapshot date.');
            return false;
        }
        const accounts = getAccountsData();
        if (accounts.length === 0) {
            alert('Please add at least one bank account.');
            return false;
        }
        for (const acc of accounts) {
            if (!acc.name.trim()) {
                alert('Please enter a name for all accounts.');
                return false;
            }
        }
    }
    return true;
}

// === Account Rows ===
function addAccountRow(name = '', balance = '', color = '') {
    const existing = document.querySelectorAll('#accounts-list .item-row').length;
    const idx = existing + 1;
    if (!color) color = PRESET_COLORS[(idx - 1) % PRESET_COLORS.length];

    const div = document.createElement('div');
    div.className = 'item-row';
    div.id = `account-${idx}`;
    div.innerHTML = `
        <div class="item-row-header">
            <span>Account ${idx}</span>
            <button class="btn btn-danger" onclick="removeRow('account-${idx}', 'accounts-list', 'Account', 'account')">Remove</button>
        </div>
        <div class="item-fields">
            <div class="form-group">
                <label>Account Name</label>
                <div class="name-with-color">
                    <input type="text" class="acc-name" value="${name}" placeholder="e.g. BCA Savings">
                    ${createColorPicker(color, 'acc-color')}
                </div>
            </div>
            <div class="form-group">
                <label>Current Balance (IDR)</label>
                <input type="text" class="acc-balance money-input" inputmode="numeric" value="${balance}" placeholder="0">
            </div>
        </div>
    `;
    document.getElementById('accounts-list').appendChild(div);
    div.querySelectorAll('.money-input').forEach(setupMoneyInput);
}

function addCardRow(name = '', outstanding = '', limit = '', color = '') {
    const existing = document.querySelectorAll('#cards-list .item-row').length;
    const idx = existing + 1;
    if (!color) color = PRESET_COLORS[(idx - 1) % PRESET_COLORS.length];

    const div = document.createElement('div');
    div.className = 'item-row';
    div.id = `card-${idx}`;
    div.innerHTML = `
        <div class="item-row-header">
            <span>Card ${idx}</span>
            <button class="btn btn-danger" onclick="removeRow('card-${idx}', 'cards-list', 'Card', 'card')">Remove</button>
        </div>
        <div class="item-fields">
            <div class="form-group">
                <label>Card Name</label>
                <div class="name-with-color">
                    <input type="text" class="card-name" value="${name}" placeholder="e.g. BCA Visa">
                    ${createColorPicker(color, 'card-color')}
                </div>
            </div>
            <div class="form-group">
                <label>Outstanding Balance (IDR)</label>
                <input type="text" class="card-outstanding money-input" inputmode="numeric" value="${outstanding}" placeholder="0">
            </div>
            <div class="form-group">
                <label>Credit Limit (IDR, optional)</label>
                <input type="text" class="card-limit money-input" inputmode="numeric" value="${limit}" placeholder="0">
            </div>
        </div>
    `;
    document.getElementById('cards-list').appendChild(div);
    div.querySelectorAll('.money-input').forEach(setupMoneyInput);
}

function addInvestmentRow(name = '', value = '', color = '') {
    const existing = document.querySelectorAll('#investments-list .item-row').length;
    const idx = existing + 1;
    if (!color) color = PRESET_COLORS[(idx - 1) % PRESET_COLORS.length];

    const div = document.createElement('div');
    div.className = 'item-row';
    div.id = `investment-${idx}`;
    div.innerHTML = `
        <div class="item-row-header">
            <span>Investment ${idx}</span>
            <button class="btn btn-danger" onclick="removeRow('investment-${idx}', 'investments-list', 'Investment', 'investment')">Remove</button>
        </div>
        <div class="item-fields">
            <div class="form-group">
                <label>Investment Name</label>
                <div class="name-with-color">
                    <input type="text" class="inv-name" value="${name}" placeholder="e.g. Reksa Dana">
                    ${createColorPicker(color, 'inv-color')}
                </div>
            </div>
            <div class="form-group">
                <label>Current Value (IDR)</label>
                <input type="text" class="inv-value money-input" inputmode="numeric" value="${value}" placeholder="0">
            </div>
        </div>
    `;
    document.getElementById('investments-list').appendChild(div);
    div.querySelectorAll('.money-input').forEach(setupMoneyInput);
}

function removeRow(id, listId, label, prefix) {
    document.getElementById(id).remove();
    // Re-number remaining rows
    const rows = document.querySelectorAll(`#${listId} .item-row`);
    rows.forEach((row, i) => {
        const num = i + 1;
        row.id = `${prefix}-${num}`;
        row.querySelector('.item-row-header span').textContent = `${label} ${num}`;
        row.querySelector('.item-row-header button').setAttribute('onclick',
            `removeRow('${prefix}-${num}', '${listId}', '${label}', '${prefix}')`);
    });
}

// === Gather form data ===
function getAccountsData() {
    const rows = document.querySelectorAll('#accounts-list .item-row');
    return Array.from(rows).map(row => ({
        name: row.querySelector('.acc-name').value,
        opening_balance: getMoneyValue(row.querySelector('.acc-balance')),
        color: getSelectedColor(row, 'acc-color'),
        is_active: true
    }));
}

function getCardsData() {
    const rows = document.querySelectorAll('#cards-list .item-row');
    return Array.from(rows).map(row => ({
        name: row.querySelector('.card-name').value,
        opening_balance: getMoneyValue(row.querySelector('.card-outstanding')),
        credit_limit: getMoneyValue(row.querySelector('.card-limit')),
        color: getSelectedColor(row, 'card-color'),
        is_active: true
    }));
}

function getInvestmentsData() {
    const rows = document.querySelectorAll('#investments-list .item-row');
    return Array.from(rows).map(row => {
        const val = getMoneyValue(row.querySelector('.inv-value'));
        return {
            name: row.querySelector('.inv-name').value,
            current_value: val,
            opening_value: val,
            color: getSelectedColor(row, 'inv-color'),
            is_active: true,
            last_updated: new Date().toISOString()
        };
    });
}

// === Review ===
function buildReview() {
    const snapshotDate = document.getElementById('snapshot-date').value;
    const accounts = getAccountsData();
    const cards = getCardsData();
    const investments = getInvestmentsData();

    const totalCash = accounts.reduce((s, a) => s + a.opening_balance, 0);
    const totalLiabilities = cards.reduce((s, c) => s + c.opening_balance, 0);
    const totalInvestments = investments.reduce((s, i) => s + i.current_value, 0);
    const netWorth = totalCash - totalLiabilities + totalInvestments;

    document.getElementById('review-snapshot').innerHTML = `
        <h3>Snapshot Date</h3>
        <div class="review-item">
            <span class="review-item-name">Starting from</span>
            <span class="review-item-value">${new Date(snapshotDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
    `;

    document.getElementById('review-accounts').innerHTML = `
        <h3>Bank Accounts</h3>
        ${accounts.map(a => `
            <div class="review-item">
                <span class="review-item-name">
                    <span class="color-dot" style="background:${a.color}"></span>
                    ${a.name}
                </span>
                <span class="review-item-value">${formatIDR(a.opening_balance)}</span>
            </div>
        `).join('')}
        <div class="review-item" style="border-top:1px solid var(--border); padding-top:8px; margin-top:4px;">
            <span class="review-item-name" style="font-weight:500;">Total Cash</span>
            <span class="review-item-value" style="color:var(--green)">${formatIDR(totalCash)}</span>
        </div>
    `;

    const cardsEl = document.getElementById('review-cards');
    if (cards.length > 0) {
        cardsEl.innerHTML = `
            <h3>Credit Cards</h3>
            ${cards.map(c => `
                <div class="review-item">
                    <span class="review-item-name">
                        <span class="color-dot" style="background:${c.color}"></span>
                        ${c.name}
                    </span>
                    <span class="review-item-value" style="color:var(--red)">${formatIDR(c.opening_balance)}</span>
                </div>
            `).join('')}
        `;
        cardsEl.classList.remove('hidden');
    } else {
        cardsEl.innerHTML = '';
        cardsEl.classList.add('hidden');
    }

    const invEl = document.getElementById('review-investments');
    if (investments.length > 0) {
        invEl.innerHTML = `
            <h3>Investments</h3>
            ${investments.map(i => `
                <div class="review-item">
                    <span class="review-item-name">
                        <span class="color-dot" style="background:${i.color}"></span>
                        ${i.name}
                    </span>
                    <span class="review-item-value">${formatIDR(i.current_value)}</span>
                </div>
            `).join('')}
        `;
        invEl.classList.remove('hidden');
    } else {
        invEl.innerHTML = '';
        invEl.classList.add('hidden');
    }

    document.getElementById('review-summary').innerHTML = `
        <h3>Net Worth</h3>
        <div class="review-item">
            <span class="review-item-name">Cash</span>
            <span class="review-item-value" style="color:var(--green)">${formatIDR(totalCash)}</span>
        </div>
        ${totalLiabilities > 0 ? `
        <div class="review-item">
            <span class="review-item-name">Liabilities</span>
            <span class="review-item-value" style="color:var(--red)">-${formatIDR(totalLiabilities)}</span>
        </div>` : ''}
        ${totalInvestments > 0 ? `
        <div class="review-item">
            <span class="review-item-name">Investments</span>
            <span class="review-item-value">${formatIDR(totalInvestments)}</span>
        </div>` : ''}
        <div class="review-item" style="border-top:1px solid var(--accent); padding-top:8px; margin-top:4px;">
            <span class="review-item-name" style="font-weight:600;">True Net Worth</span>
            <span class="review-item-value" style="font-size:18px;">${formatIDR(netWorth)}</span>
        </div>
    `;
}

// === Save onboarding ===
async function saveOnboarding() {
    const btn = document.getElementById('save-btn');
    const errorEl = document.getElementById('onboarding-error');
    btn.classList.add('loading');
    errorEl.classList.add('hidden');

    try {
        const snapshotDate = document.getElementById('snapshot-date').value + ' 00:00:00.000Z';
        const accounts = getAccountsData();
        const cards = getCardsData();
        const investments = getInvestmentsData();

        await API.create('opening_balance', { snapshot_date: snapshotDate });

        for (const acc of accounts) {
            await API.create('accounts', acc);
        }

        for (const card of cards) {
            await API.create('credit_cards', card);
        }

        for (const inv of investments) {
            await API.create('investments', inv);
        }

        showScreen('dashboard-screen');
        loadDashboard();

    } catch (err) {
        errorEl.textContent = 'Failed to save: ' + err.message;
        errorEl.classList.remove('hidden');
    } finally {
        btn.classList.remove('loading');
    }
}

// === Dashboard ===
async function loadDashboard() {
    const loadingEl = document.getElementById('dash-loading');
    const errorEl = document.getElementById('dash-error');

    loadingEl.classList.remove('hidden');
    errorEl.classList.add('hidden');
    document.getElementById('dash-accounts-section').classList.add('hidden');
    document.getElementById('dash-cards-section').classList.add('hidden');
    document.getElementById('dash-investments-section').classList.add('hidden');
    document.querySelector('.summary-cards').classList.add('hidden');

    try {
        const [accountsRes, cardsRes, investmentsRes] = await Promise.all([
            API.list('accounts'),
            API.list('credit_cards'),
            API.list('investments')
        ]);

        const accounts = accountsRes.items || [];
        const cards = cardsRes.items || [];
        const investments = investmentsRes.items || [];

        // Store for transaction modal
        dashAccounts = accounts;
        dashCards = cards;
        dashInvestments = investments;

        const totalCash = accounts.reduce((s, a) => s + (a.opening_balance || 0), 0);
        const totalLiabilities = cards.reduce((s, c) => s + (c.opening_balance || 0), 0);
        const totalInvestments = investments.reduce((s, i) => s + (i.current_value || 0), 0);
        const netWorth = totalCash - totalLiabilities + totalInvestments;

        document.getElementById('dash-total-cash').textContent = formatIDR(totalCash);
        document.getElementById('dash-total-liabilities').textContent = formatIDR(totalLiabilities);
        document.getElementById('dash-net-worth').textContent = formatIDR(netWorth);
        document.querySelector('.summary-cards').classList.remove('hidden');

        if (accounts.length > 0) {
            document.getElementById('dash-accounts').innerHTML = accounts.map(a => `
                <div class="review-item">
                    <span class="review-item-name">
                        <span class="color-dot" style="background:${a.color}"></span>
                        ${a.name}
                    </span>
                    <span class="review-item-value">${formatIDR(a.opening_balance)}</span>
                </div>
            `).join('');
            document.getElementById('dash-accounts-section').classList.remove('hidden');
        }

        if (cards.length > 0) {
            document.getElementById('dash-cards').innerHTML = cards.map(c => `
                <div class="review-item">
                    <span class="review-item-name">
                        <span class="color-dot" style="background:${c.color}"></span>
                        ${c.name}
                    </span>
                    <span class="review-item-value" style="color:var(--red)">
                        ${formatIDR(c.opening_balance)}
                        ${c.credit_limit ? `<span class="review-item-sub"> / ${formatIDR(c.credit_limit)}</span>` : ''}
                    </span>
                </div>
            `).join('');
            document.getElementById('dash-cards-section').classList.remove('hidden');
        }

        if (investments.length > 0) {
            document.getElementById('dash-investments').innerHTML = investments.map(i => `
                <div class="review-item">
                    <span class="review-item-name">
                        <span class="color-dot" style="background:${i.color}"></span>
                        ${i.name}
                    </span>
                    <span class="review-item-value" style="color:var(--blue)">${formatIDR(i.current_value)}</span>
                </div>
            `).join('');
            document.getElementById('dash-investments-section').classList.remove('hidden');
        }

    } catch (err) {
        errorEl.textContent = 'Failed to load dashboard: ' + err.message;
        errorEl.classList.remove('hidden');
    } finally {
        loadingEl.classList.add('hidden');
    }
}

function handleLogout() {
    API.logout();
    showScreen('login-screen');
}

// === Transaction Modal ===
const EXPENSE_CATEGORIES = ['Food & Drinks', 'Transport', 'Shopping', 'Bills & Utilities', 'Entertainment', 'Health', 'Education', 'Personal Care', 'Gifts & Donations', 'Wedding', 'Other'];
const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Investment Return', 'Gift', 'Other'];

let txnType = 'expense';
let dashAccounts = [];
let dashCards = [];
let dashInvestments = [];

function openTransactionModal() {
    const overlay = document.getElementById('txn-overlay');
    const dateInput = document.getElementById('txn-date');
    dateInput.value = new Date().toISOString().split('T')[0];

    // Reset form
    document.getElementById('txn-amount').value = '';
    document.getElementById('txn-amount').dataset.rawValue = '0';
    document.getElementById('txn-description').value = '';
    document.getElementById('txn-error').classList.add('hidden');
    document.getElementById('txn-payment-method').value = 'cash';
    document.getElementById('txn-save-btn').classList.remove('loading');

    setTxnType('expense');
    populateDropdowns();
    onPaymentMethodChange();
    setupMoneyInput(document.getElementById('txn-amount'));

    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('open'));
}

function closeTransactionModal() {
    const overlay = document.getElementById('txn-overlay');
    overlay.classList.remove('open');
    setTimeout(() => overlay.classList.add('hidden'), 300);
}

function setTxnType(type) {
    txnType = type;
    document.querySelectorAll('.txn-type-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.type === type);
    });

    const catGroup = document.getElementById('txn-category-group');
    const descGroup = document.getElementById('txn-description-group');
    const paymentSection = document.getElementById('txn-payment-section');
    const accountGroup = document.getElementById('txn-account-group');
    const cardGroup = document.getElementById('txn-card-group');
    const toAccountGroup = document.getElementById('txn-to-account-group');
    const investmentGroup = document.getElementById('txn-investment-group');
    const transferTypeGroup = document.getElementById('txn-transfer-type-group');
    const accountLabel = accountGroup.querySelector('label');

    // Hide all optional sections first
    catGroup.classList.add('hidden');
    descGroup.classList.add('hidden');
    paymentSection.classList.add('hidden');
    cardGroup.classList.add('hidden');
    toAccountGroup.classList.add('hidden');
    investmentGroup.classList.add('hidden');
    transferTypeGroup.classList.add('hidden');
    accountGroup.classList.remove('hidden');

    if (type === 'cc_payment') {
        accountLabel.textContent = 'Pay From (Account)';
        cardGroup.classList.remove('hidden');
        cardGroup.querySelector('label').textContent = 'Pay To (Credit Card)';
    } else if (type === 'transfer') {
        transferTypeGroup.classList.remove('hidden');
        document.getElementById('txn-transfer-type').value = 'buy_investment';
        onTransferTypeChange();
    } else {
        catGroup.classList.remove('hidden');
        descGroup.classList.remove('hidden');
        accountLabel.textContent = 'Account';
        cardGroup.querySelector('label').textContent = 'Credit Card';

        const catSelect = document.getElementById('txn-category');
        const cats = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
        catSelect.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');

        paymentSection.classList.toggle('hidden', type === 'income');
        if (type === 'expense') {
            onPaymentMethodChange();
        }
    }
}

function onTransferTypeChange() {
    const subType = document.getElementById('txn-transfer-type').value;
    const accountGroup = document.getElementById('txn-account-group');
    const toAccountGroup = document.getElementById('txn-to-account-group');
    const investmentGroup = document.getElementById('txn-investment-group');
    const accountLabel = accountGroup.querySelector('label');

    toAccountGroup.classList.add('hidden');
    investmentGroup.classList.add('hidden');
    accountGroup.classList.remove('hidden');

    if (subType === 'buy_investment') {
        accountLabel.textContent = 'From Account';
        investmentGroup.classList.remove('hidden');
        investmentGroup.querySelector('label').textContent = 'To Investment';
    } else if (subType === 'sell_investment') {
        investmentGroup.classList.remove('hidden');
        investmentGroup.querySelector('label').textContent = 'From Investment';
        accountLabel.textContent = 'To Account';
    } else {
        accountLabel.textContent = 'From Account';
        toAccountGroup.classList.remove('hidden');
    }
}

function populateDropdowns() {
    const accOptions = dashAccounts.map(a =>
        `<option value="${a.id}">${a.name}</option>`
    ).join('');

    document.getElementById('txn-account').innerHTML = accOptions;
    document.getElementById('txn-to-account').innerHTML = accOptions;

    document.getElementById('txn-card').innerHTML = dashCards.map(c =>
        `<option value="${c.id}">${c.name}</option>`
    ).join('');

    document.getElementById('txn-investment').innerHTML = dashInvestments.map(i =>
        `<option value="${i.id}">${i.name}</option>`
    ).join('');
}

function onPaymentMethodChange() {
    const method = document.getElementById('txn-payment-method').value;
    document.getElementById('txn-card-group').classList.toggle('hidden', method !== 'credit_card');
    document.getElementById('txn-account-group').classList.toggle('hidden', method === 'credit_card');
}

async function saveTransaction() {
    const btn = document.getElementById('txn-save-btn');
    const errorEl = document.getElementById('txn-error');
    errorEl.classList.add('hidden');

    const amount = getMoneyValue(document.getElementById('txn-amount'));
    const date = document.getElementById('txn-date').value;

    // Validate
    if (!amount || amount <= 0) {
        errorEl.textContent = 'Please enter an amount.';
        errorEl.classList.remove('hidden');
        return;
    }
    if (!date) {
        errorEl.textContent = 'Please select a date.';
        errorEl.classList.remove('hidden');
        return;
    }

    const txnData = {
        type: txnType,
        amount: amount,
        date: date + ' 00:00:00.000Z'
    };

    if (txnType === 'cc_payment') {
        const accountId = document.getElementById('txn-account').value;
        const cardId = document.getElementById('txn-card').value;
        if (!accountId) { errorEl.textContent = 'Please select an account.'; errorEl.classList.remove('hidden'); return; }
        if (!cardId) { errorEl.textContent = 'Please select a credit card.'; errorEl.classList.remove('hidden'); return; }
        const card = dashCards.find(c => c.id === cardId);
        if (card && amount > card.opening_balance) {
            errorEl.textContent = `Amount exceeds outstanding balance (${formatIDR(card.opening_balance)}).`;
            errorEl.classList.remove('hidden');
            return;
        }
        txnData.payment_method = 'cash';
        txnData.account_id = accountId;
        txnData.credit_card_id = cardId;
        txnData.category = 'CC Payment';
        txnData.description = 'Credit card payment';
    } else if (txnType === 'transfer') {
        const subType = document.getElementById('txn-transfer-type').value;
        const accountId = document.getElementById('txn-account').value;
        if (!accountId) { errorEl.textContent = 'Please select an account.'; errorEl.classList.remove('hidden'); return; }
        txnData.account_id = accountId;
        txnData.payment_method = 'cash';

        if (subType === 'buy_investment') {
            const invId = document.getElementById('txn-investment').value;
            if (!invId) { errorEl.textContent = 'Please select an investment.'; errorEl.classList.remove('hidden'); return; }
            txnData.type = 'investment_transfer';
            txnData.category = 'Buy Investment';
            txnData.description = 'Investment purchase';
            txnData.direction = 'out';
            txnData.investment_id = invId;
        } else if (subType === 'sell_investment') {
            const invId = document.getElementById('txn-investment').value;
            if (!invId) { errorEl.textContent = 'Please select an investment.'; errorEl.classList.remove('hidden'); return; }
            const inv = dashInvestments.find(i => i.id === invId);
            if (inv && amount > inv.current_value) {
                errorEl.textContent = `Amount exceeds investment value (${formatIDR(inv.current_value)}).`;
                errorEl.classList.remove('hidden');
                return;
            }
            txnData.type = 'investment_transfer';
            txnData.category = 'Sell Investment';
            txnData.description = 'Investment sale';
            txnData.direction = 'in';
            txnData.investment_id = invId;
        } else {
            const toAccountId = document.getElementById('txn-to-account').value;
            if (!toAccountId) { errorEl.textContent = 'Please select a destination account.'; errorEl.classList.remove('hidden'); return; }
            if (accountId === toAccountId) { errorEl.textContent = 'From and To accounts must be different.'; errorEl.classList.remove('hidden'); return; }
            txnData.type = 'cash_transfer';
            txnData.category = 'Cash Transfer';
            txnData.description = 'Transfer between accounts';
            txnData.to_account_id = toAccountId;
        }
    } else {
        const category = document.getElementById('txn-category').value;
        const description = document.getElementById('txn-description').value.trim();
        const paymentMethod = document.getElementById('txn-payment-method').value;
        txnData.category = category;
        txnData.description = description;

        if (txnType === 'expense' && paymentMethod === 'credit_card') {
            const cardId = document.getElementById('txn-card').value;
            if (!cardId) { errorEl.textContent = 'Please select a credit card.'; errorEl.classList.remove('hidden'); return; }
            txnData.payment_method = 'credit_card';
            txnData.credit_card_id = cardId;
        } else {
            const accountId = document.getElementById('txn-account').value;
            if (!accountId) { errorEl.textContent = 'Please select an account.'; errorEl.classList.remove('hidden'); return; }
            txnData.payment_method = 'cash';
            txnData.account_id = accountId;
        }
    }

    btn.classList.add('loading');

    try {
        await API.create('transactions', txnData);

        // Update balances
        if (txnType === 'cc_payment') {
            const account = dashAccounts.find(a => a.id === txnData.account_id);
            const card = dashCards.find(c => c.id === txnData.credit_card_id);
            if (account) await API.update('accounts', account.id, { opening_balance: account.opening_balance - amount });
            if (card) await API.update('credit_cards', card.id, { opening_balance: card.opening_balance - amount });
        } else if (txnType === 'transfer') {
            if (txnData.type === 'investment_transfer' && txnData.direction === 'out') {
                const account = dashAccounts.find(a => a.id === txnData.account_id);
                const inv = dashInvestments.find(i => i.id === txnData.investment_id);
                if (account) await API.update('accounts', account.id, { opening_balance: account.opening_balance - amount });
                if (inv) await API.update('investments', inv.id, { current_value: inv.current_value + amount, last_updated: new Date().toISOString() });
            } else if (txnData.type === 'investment_transfer' && txnData.direction === 'in') {
                const account = dashAccounts.find(a => a.id === txnData.account_id);
                const inv = dashInvestments.find(i => i.id === txnData.investment_id);
                if (inv) await API.update('investments', inv.id, { current_value: inv.current_value - amount, last_updated: new Date().toISOString() });
                if (account) await API.update('accounts', account.id, { opening_balance: account.opening_balance + amount });
            } else {
                const fromAcc = dashAccounts.find(a => a.id === txnData.account_id);
                const toAcc = dashAccounts.find(a => a.id === txnData.to_account_id);
                if (fromAcc) await API.update('accounts', fromAcc.id, { opening_balance: fromAcc.opening_balance - amount });
                if (toAcc) await API.update('accounts', toAcc.id, { opening_balance: toAcc.opening_balance + amount });
            }
        } else if (txnType === 'expense' && txnData.payment_method === 'credit_card') {
            const card = dashCards.find(c => c.id === txnData.credit_card_id);
            if (card) await API.update('credit_cards', card.id, { opening_balance: card.opening_balance + amount });
        } else {
            const account = dashAccounts.find(a => a.id === txnData.account_id);
            if (account) {
                const newBalance = txnType === 'income'
                    ? account.opening_balance + amount
                    : account.opening_balance - amount;
                await API.update('accounts', account.id, { opening_balance: newBalance });
            }
        }

        closeTransactionModal();
        loadDashboard();

    } catch (err) {
        errorEl.textContent = 'Failed to save: ' + err.message;
        errorEl.classList.remove('hidden');
    } finally {
        btn.classList.remove('loading');
    }
}

// === History ===
let allTxns = [];
let historyMonths = [];
let currentMonthIdx = 0;

function openHistory() {
    showScreen('history-screen');
    loadHistory();
}

function closeHistory() {
    showScreen('dashboard-screen');
}

function changeMonth(delta) {
    const newIdx = currentMonthIdx + delta;
    if (newIdx >= 0 && newIdx < historyMonths.length) {
        currentMonthIdx = newIdx;
        renderMonth();
    }
}

async function loadHistory() {
    const listEl = document.getElementById('history-list');
    const loadingEl = document.getElementById('history-loading');
    const emptyEl = document.getElementById('history-empty');
    const errorEl = document.getElementById('history-error');
    const navEl = document.getElementById('history-month-nav');

    listEl.innerHTML = '';
    navEl.classList.add('hidden');
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    errorEl.classList.add('hidden');

    try {
        const res = await API.list('transactions', {
            sort: '-date',
            perPage: 500,
            expand: 'account_id,credit_card_id,investment_id,to_account_id'
        });

        allTxns = (res.items || []).map(txn => ({
            ...txn,
            _dateStr: txn.date ? txn.date.split(' ')[0].split('T')[0] : '1970-01-01'
        }));

        if (allTxns.length === 0) {
            emptyEl.classList.remove('hidden');
            return;
        }

        // Get unique months sorted latest first
        const monthSet = new Set(allTxns.map(t => t._dateStr.substring(0, 7)));
        historyMonths = [...monthSet].sort().reverse();
        currentMonthIdx = 0;

        navEl.classList.remove('hidden');
        renderMonth();

    } catch (err) {
        errorEl.textContent = 'Failed to load history: ' + err.message;
        errorEl.classList.remove('hidden');
    } finally {
        loadingEl.classList.add('hidden');
    }
}

function renderMonth() {
    const listEl = document.getElementById('history-list');
    const monthKey = historyMonths[currentMonthIdx];
    const [y, m] = monthKey.split('-');

    // Update month nav
    document.getElementById('history-month-label').textContent =
        new Date(y, m - 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    document.getElementById('history-prev-btn').classList.toggle('nav-disabled', currentMonthIdx >= historyMonths.length - 1);
    document.getElementById('history-next-btn').classList.toggle('nav-disabled', currentMonthIdx <= 0);

    // Filter and sort: by date desc, then by id desc (latest created first within same date)
    const items = allTxns
        .filter(t => t._dateStr.substring(0, 7) === monthKey)
        .sort((a, b) => {
            const dateCmp = b._dateStr.localeCompare(a._dateStr);
            if (dateCmp !== 0) return dateCmp;
            return b.id.localeCompare(a.id);
        });

    let html = '';
    for (const txn of items) {
        const dayLabel = new Date(txn._dateStr).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
        const { label, detail, amountClass, sign } = getHistoryDisplay(txn);
        html += `
            <div class="history-item">
                <div class="history-item-left">
                    <span class="history-item-label">${label}</span>
                    <span class="history-item-detail">${detail}</span>
                </div>
                <div class="history-item-right">
                    <span class="history-item-amount ${amountClass}">${sign}${formatIDR(txn.amount)}</span>
                    <span class="history-item-date">${dayLabel}</span>
                </div>
            </div>`;
    }

    listEl.innerHTML = html;
    listEl.scrollTop = 0;
}

function getHistoryDisplay(txn) {
    const exp = txn.expand || {};
    const accName = exp.account_id?.name || '';
    const cardName = exp.credit_card_id?.name || '';
    const invName = exp.investment_id?.name || '';
    const toAccName = exp.to_account_id?.name || '';

    switch (txn.type) {
        case 'income':
            return {
                label: txn.category || 'Income',
                detail: txn.description ? `${txn.description} · ${accName}` : accName,
                amountClass: 'amount-green',
                sign: '+'
            };
        case 'expense':
            const target = txn.payment_method === 'credit_card' ? cardName : accName;
            return {
                label: txn.category || 'Expense',
                detail: txn.description ? `${txn.description} · ${target}` : target,
                amountClass: 'amount-red',
                sign: '-'
            };
        case 'cc_payment':
            return {
                label: 'CC Payment',
                detail: `${accName} → ${cardName}`,
                amountClass: 'amount-blue',
                sign: ''
            };
        case 'investment_transfer':
            if (txn.direction === 'out') {
                return {
                    label: 'Buy Investment',
                    detail: `${accName} → ${invName}`,
                    amountClass: 'amount-purple',
                    sign: ''
                };
            } else {
                return {
                    label: 'Sell Investment',
                    detail: `${invName} → ${accName}`,
                    amountClass: 'amount-purple',
                    sign: ''
                };
            }
        case 'cash_transfer':
            return {
                label: 'Cash Transfer',
                detail: `${accName} → ${toAccName}`,
                amountClass: 'amount-purple',
                sign: ''
            };
        default:
            return {
                label: txn.category || txn.type,
                detail: txn.description || '',
                amountClass: '',
                sign: ''
            };
    }
}

// === Settings ===
function openSettings() {
    showScreen('settings-screen');
    initSettingsForm();
}

function closeSettings() {
    showScreen('dashboard-screen');
    loadDashboard();
}

function initSettingsForm() {
    // Render color pickers
    renderSettingsColors('settings-acc-colors', 0);
    renderSettingsColors('settings-card-colors', 1);
    renderSettingsColors('settings-inv-colors', 2);
}

function openSettingsModal(type) {
    const overlay = document.getElementById('settings-modal-' + type);

    // Reset form fields for this modal
    if (type === 'acc') {
        document.getElementById('settings-acc-name').value = '';
        document.getElementById('settings-acc-balance').value = '';
        document.getElementById('settings-acc-balance').dataset.rawValue = '0';
        setupMoneyInput(document.getElementById('settings-acc-balance'));
    } else if (type === 'card') {
        document.getElementById('settings-card-name').value = '';
        document.getElementById('settings-card-outstanding').value = '';
        document.getElementById('settings-card-outstanding').dataset.rawValue = '0';
        document.getElementById('settings-card-limit').value = '';
        document.getElementById('settings-card-limit').dataset.rawValue = '0';
        overlay.querySelectorAll('.money-input').forEach(setupMoneyInput);
    } else if (type === 'inv') {
        document.getElementById('settings-inv-name').value = '';
        document.getElementById('settings-inv-value').value = '';
        document.getElementById('settings-inv-value').dataset.rawValue = '0';
        setupMoneyInput(document.getElementById('settings-inv-value'));
    } else if (type === 'reset') {
        document.getElementById('settings-reset-date').value = new Date().toISOString().split('T')[0];
    }

    // Hide messages
    overlay.querySelectorAll('.error-message, .success-message').forEach(el => el.classList.add('hidden'));

    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('open'));
}

function closeSettingsModal(type) {
    const overlay = document.getElementById('settings-modal-' + type);
    overlay.classList.remove('open');
    setTimeout(() => overlay.classList.add('hidden'), 300);
}

function renderSettingsColors(containerId, defaultIdx) {
    const container = document.getElementById(containerId);
    container.innerHTML = PRESET_COLORS.map((c, i) =>
        `<button type="button" class="color-swatch ${i === defaultIdx ? 'selected' : ''}" data-color="${c}" style="background:${c}" onclick="this.parentElement.querySelectorAll('.color-swatch').forEach(s=>s.classList.remove('selected'));this.classList.add('selected')"></button>`
    ).join('');
}

function getSettingsColor(containerId) {
    const selected = document.querySelector(`#${containerId} .color-swatch.selected`);
    return selected ? selected.dataset.color : PRESET_COLORS[0];
}

function showSettingsMsg(id, msg, isError) {
    const el = document.getElementById(id);
    el.textContent = msg;
    el.classList.remove('hidden');
    if (!isError) setTimeout(() => el.classList.add('hidden'), 3000);
}

async function settingsAddAccount() {
    const name = document.getElementById('settings-acc-name').value.trim();
    const balance = getMoneyValue(document.getElementById('settings-acc-balance'));
    const color = getSettingsColor('settings-acc-colors');

    document.getElementById('settings-acc-error').classList.add('hidden');
    document.getElementById('settings-acc-success').classList.add('hidden');

    if (!name) { showSettingsMsg('settings-acc-error', 'Please enter an account name.', true); return; }

    try {
        await API.create('accounts', {
            name, opening_balance: balance, color, is_active: true
        });
        closeSettingsModal('acc');
    } catch (err) {
        showSettingsMsg('settings-acc-error', 'Failed: ' + err.message, true);
    }
}

async function settingsAddCard() {
    const name = document.getElementById('settings-card-name').value.trim();
    const outstanding = getMoneyValue(document.getElementById('settings-card-outstanding'));
    const limit = getMoneyValue(document.getElementById('settings-card-limit'));
    const color = getSettingsColor('settings-card-colors');

    document.getElementById('settings-card-error').classList.add('hidden');
    document.getElementById('settings-card-success').classList.add('hidden');

    if (!name) { showSettingsMsg('settings-card-error', 'Please enter a card name.', true); return; }

    try {
        await API.create('credit_cards', {
            name, opening_balance: outstanding, credit_limit: limit, color, is_active: true
        });
        closeSettingsModal('card');
    } catch (err) {
        showSettingsMsg('settings-card-error', 'Failed: ' + err.message, true);
    }
}

async function settingsAddInvestment() {
    const name = document.getElementById('settings-inv-name').value.trim();
    const value = getMoneyValue(document.getElementById('settings-inv-value'));
    const color = getSettingsColor('settings-inv-colors');

    document.getElementById('settings-inv-error').classList.add('hidden');
    document.getElementById('settings-inv-success').classList.add('hidden');

    if (!name) { showSettingsMsg('settings-inv-error', 'Please enter an investment name.', true); return; }

    try {
        await API.create('investments', {
            name, current_value: value, opening_value: value, color, is_active: true, last_updated: new Date().toISOString()
        });
        closeSettingsModal('inv');
    } catch (err) {
        showSettingsMsg('settings-inv-error', 'Failed: ' + err.message, true);
    }
}

async function settingsResetBalance() {
    const date = document.getElementById('settings-reset-date').value;
    document.getElementById('settings-reset-error').classList.add('hidden');
    document.getElementById('settings-reset-success').classList.add('hidden');

    if (!date) { showSettingsMsg('settings-reset-error', 'Please select a date.', true); return; }

    if (!confirm('This will delete ALL transactions and set current balances as the new opening balances. Are you sure?')) return;

    try {
        // Fetch current data
        const [accountsRes, cardsRes, investmentsRes, txnsRes, obRes] = await Promise.all([
            API.list('accounts'),
            API.list('credit_cards'),
            API.list('investments'),
            API.list('transactions', { perPage: 500 }),
            API.list('opening_balance', { perPage: 1 })
        ]);

        // Delete all transactions
        const txns = txnsRes.items || [];
        for (const txn of txns) {
            await API.delete('transactions', txn.id);
        }

        // Update opening balances for accounts (current balance becomes new opening)
        for (const acc of (accountsRes.items || [])) {
            await API.update('accounts', acc.id, { opening_balance: acc.opening_balance });
        }

        // Update opening balances for cards
        for (const card of (cardsRes.items || [])) {
            await API.update('credit_cards', card.id, { opening_balance: card.opening_balance });
        }

        // Update opening values for investments
        for (const inv of (investmentsRes.items || [])) {
            await API.update('investments', inv.id, { opening_value: inv.current_value });
        }

        // Update snapshot date
        const ob = (obRes.items || [])[0];
        if (ob) {
            await API.update('opening_balance', ob.id, { snapshot_date: date + ' 00:00:00.000Z' });
        }

        closeSettingsModal('reset');

    } catch (err) {
        showSettingsMsg('settings-reset-error', 'Failed: ' + err.message, true);
    }
}
