const categoriesData = [
    {id:9,name:"General Knowledge"},
    {id:10,name:"Entertainment: Books"},
    {id:11,name:"Entertainment: Film"},
    {id:12,name:"Entertainment: Music"},
    {id:13,name:"Entertainment: Musicals & Theatres"},
    {id:14,name:"Entertainment: Television"},
    {id:15,name:"Entertainment: Video Games"},
    {id:16,name:"Entertainment: Board Games"},
    {id:17,name:"Science & Nature"},
    {id:18,name:"Science: Computers"},
    {id:19,name:"Science: Mathematics"},
    {id:20,name:"Mythology"},
    {id:21,name:"Sports"},
    {id:22,name:"Geography"},
    {id:23,name:"History"},
    {id:24,name:"Politics"},
    {id:25,name:"Art"},
    {id:26,name:"Celebrities"},
    {id:27,name:"Animals"},
    {id:28,name:"Vehicles"},
    {id:29,name:"Entertainment: Comics"},
    {id:30,name:"Science: Gadgets"},
    {id:31,name:"Entertainment: Japanese Anime & Manga"},
    {id:32,name:"Entertainment: Cartoon & Animations"}
];

const state = {
    allQuestions: [],
    filteredQuestions: [],
    currentIndex: 0,
    score: 0,
    hasAnswered: false,
    answerHistory: [],
    questionStartTime: 0,
    currentStreak: 0,
    bestStreak: 0,
    lifelineAvailable: true,
    timedMode: false,
    timerInterval: null,
    roundRecorded: false
};

const UI = {
    themeT: document.getElementById('theme-toggle'),
    catSel: document.getElementById('category-select'),
    diffSel: document.getElementById('difficulty-select'),
    sortSel: document.getElementById('sort-select'),
    searchInput: document.getElementById('search-input'),
    vLoad: document.getElementById('loading-view'),
    vError: document.getElementById('error-view'),
    vQuiz: document.getElementById('quiz-view'),
    vEmpty: document.getElementById('empty-view'),
    vAnalytics: document.getElementById('analytics-view'),
    analyticsScore: document.getElementById('analytics-score'),
    analyticsTime: document.getElementById('analytics-time'),
    analyticsAccuracy: document.getElementById('analytics-accuracy'),
    analyticsBadges: document.getElementById('analytics-badges'),
    btnPlayAgain: document.getElementById('play-again-btn'),
    errMsg: document.getElementById('error-message'),
    btnRetry: document.getElementById('retry-btn'),
    cooldownMsg: document.getElementById('cooldown-message'),
    btnNext: document.getElementById('next-btn'),
    qCategory: document.getElementById('question-category'),
    qDifficulty: document.getElementById('question-difficulty'),
    qText: document.getElementById('question-text'),
    scoreDisp: document.getElementById('score-display'),
    curNum: document.getElementById('current-question-num'),
    totNum: document.getElementById('total-questions-num'),
    optList: document.getElementById('options-container'),
    progressBar: document.getElementById('progress-bar'),
    timedToggle: document.getElementById('timed-mode-toggle'),
    timer: document.getElementById('question-timer'),
    timerSeconds: document.getElementById('timer-seconds'),
    timerRing: document.getElementById('timer-ring-progress'),
    streakBadge: document.getElementById('streak-badge'),
    lifeline: document.getElementById('lifeline-btn'),
    statsOpen: document.getElementById('stats-open-btn'),
    statsModal: document.getElementById('stats-modal'),
    statsClose: document.getElementById('stats-close-btn'),
    statsReset: document.getElementById('reset-stats-btn'),
    lifetimeGames: document.getElementById('lifetime-games'),
    lifetimeAccuracy: document.getElementById('lifetime-accuracy'),
    lifetimeStreak: document.getElementById('lifetime-streak'),
    lifetimeCategory: document.getElementById('lifetime-category'),
    announcer: document.getElementById('quiz-announcer')
};

const decodeText = (value) => {
    const parser = new DOMParser();
    return parser.parseFromString(String(value ?? ''), 'text/html').documentElement.textContent;
};

const TOKEN_KEY = 'opentdb_session_token';
const CACHE_KEY = 'quizmaster_last_batch';
const STATS_KEY = 'quizmaster_lifetime_stats';
const emptyLifetimeStats = () => ({ gamesPlayed: 0, totalAnswered: 0, totalCorrect: 0, bestStreak: 0, categoryStats: {} });
const loadLifetimeStats = () => {
    try { return { ...emptyLifetimeStats(), ...JSON.parse(localStorage.getItem(STATS_KEY) || '{}') }; }
    catch { return emptyLifetimeStats(); }
};
let lifetimeStats = loadLifetimeStats();
let cooldownUntil = 0;
let cooldownTimer = null;
let fetchInProgress = false;
const TIMER_DURATION_MS = 15000;
const TIMER_CIRCUMFERENCE = 2 * Math.PI * 18;

const clearQuestionTimer = () => {
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = null;
};

const announce = (message) => { UI.announcer.textContent = ''; requestAnimationFrame(() => { UI.announcer.textContent = message; }); };

const updateStreakBadge = () => {
    const multiplier = state.currentStreak >= 5 ? 2 : state.currentStreak >= 3 ? 1.5 : 1;
    UI.streakBadge.textContent = state.currentStreak ? `${state.currentStreak} streak · ${multiplier}x` : '';
    UI.streakBadge.classList.toggle('hidden', state.currentStreak < 3);
};

const startQuestionTimer = () => {
    clearQuestionTimer();
    UI.timer.classList.toggle('hidden', !state.timedMode);
    UI.timer.classList.toggle('flex', state.timedMode);
    if (!state.timedMode) return;
    const tick = () => {
        if (state.hasAnswered) return clearQuestionTimer();
        const remaining = Math.max(0, TIMER_DURATION_MS - (performance.now() - state.questionStartTime));
        const seconds = Math.ceil(remaining / 1000);
        UI.timerSeconds.textContent = seconds;
        UI.timerRing.style.strokeDashoffset = String(TIMER_CIRCUMFERENCE * (1 - remaining / TIMER_DURATION_MS));
        if (remaining <= 0) {
            clearQuestionTimer();
            registerClick(null, null, true);
        }
    };
    tick();
    state.timerInterval = setInterval(tick, 100);
};

const useLifeline = () => {
    if (!state.lifelineAvailable || state.hasAnswered) return;
    const incorrectButtons = Array.from(UI.optList.children)
        .filter(button => button.querySelector('.option-label')?.textContent !== state.filteredQuestions[state.currentIndex].correctAnswer && !button.disabled)
        .slice(0, 2);
    incorrectButtons.forEach(button => { button.disabled = true; button.classList.add('lifeline-removed'); });
    state.lifelineAvailable = false;
    UI.lifeline.disabled = true;
    UI.lifeline.setAttribute('aria-disabled', 'true');
    UI.lifeline.setAttribute('aria-pressed', 'true');
    incorrectButtons.forEach(button => button.setAttribute('aria-disabled', 'true'));
};

const setFetchControlsDisabled = (disabled) => {
    UI.btnRetry.disabled = disabled;
    UI.btnNext.disabled = disabled;
    UI.catSel.disabled = disabled;
};

const startRateLimitCooldown = () => {
    cooldownUntil = Date.now() + 5000;
    setFetchControlsDisabled(true);
    UI.cooldownMsg.classList.remove('hidden');
    const update = () => {
        const seconds = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
        UI.cooldownMsg.textContent = seconds > 0 ? `Rate limited. Try again in ${seconds} second${seconds === 1 ? '' : 's'}.` : 'You can try again now.';
        if (seconds === 0) {
            clearInterval(cooldownTimer);
            cooldownTimer = null;
            setFetchControlsDisabled(false);
            setTimeout(() => UI.cooldownMsg.classList.add('hidden'), 900);
        }
    };
    clearInterval(cooldownTimer);
    update();
    cooldownTimer = setInterval(update, 200);
};
const getToken = async (reset = false) => {
    if (reset) sessionStorage.removeItem(TOKEN_KEY);
    let token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
        const response = await fetch('https://opentdb.com/api_token.php?command=request');
        const data = await response.json();
        if (data.response_code !== 0 || !data.token) throw new Error('Could not start a trivia session.');
        token = data.token;
        sessionStorage.setItem(TOKEN_KEY, token);
    }
    return token;
};

const randomizeOrder = (arr) => arr
    .map(val => ({ val, sortVal: Math.random() }))
    .sort((a, b) => a.sortVal - b.sortVal)
    .map(obj => obj.val);

const transformQuestion = (apiData) => ({
    category: decodeText(apiData.category),
    difficulty: apiData.difficulty,
    question: decodeText(apiData.question),
    correctAnswer: decodeText(apiData.correct_answer),
    answers: randomizeOrder([
        apiData.correct_answer, 
        ...apiData.incorrect_answers
    ]).map(decodeText)
});

const activateView = (viewName) => {
    [UI.vLoad, UI.vError, UI.vQuiz, UI.vEmpty, UI.vAnalytics].map(el => {
        el.classList.add('hidden');
        el.classList.remove('flex');
    });

    if (viewName === 'loading') {
        UI.vLoad.classList.remove('hidden');
        UI.vLoad.classList.add('flex');
    } else if (viewName === 'error') {
        UI.vError.classList.remove('hidden');
        UI.vError.classList.add('flex');
    } else if (viewName === 'quiz') {
        UI.vQuiz.classList.remove('hidden');
        UI.vQuiz.classList.add('flex');
    } else if (viewName === 'empty') {
        UI.vEmpty.classList.remove('hidden');
        UI.vEmpty.classList.add('flex');
    } else if (viewName === 'analytics') {
        UI.vAnalytics.classList.remove('hidden');
        UI.vAnalytics.classList.add('flex');
    }
};

const hydrateCategories = () => {
    categoriesData.map(cat => {
        const opt = document.createElement('option');
        opt.value = cat.id;
        opt.textContent = cat.name;
        UI.catSel.appendChild(opt);
        return cat; 
    });
};

const byCategory = (category) => (question) => category === 'any' || question.category === category;
const byDifficulty = (difficulty) => (question) => difficulty === 'any' || question.difficulty === difficulty;
const bySearchTerm = (term) => (question) => {
    const normalized = term.toLowerCase().trim();
    return normalized === '' || question.question.toLowerCase().includes(normalized) ||
        question.answers.find(answer => answer.toLowerCase().includes(normalized)) !== undefined;
};

const evaluatePipeline = () => {
    const predicates = [
        byCategory(UI.catSel.value === 'any' ? 'any' : categoriesData.find(cat => String(cat.id) === UI.catSel.value)?.name),
        byDifficulty(UI.diffSel.value),
        bySearchTerm(UI.searchInput.value)
    ];
    const sortMethod = UI.sortSel.value;
    state.filteredQuestions = state.allQuestions.filter(question => predicates.every(predicate => predicate(question)));
    if (sortMethod === 'alpha') state.filteredQuestions.sort((a, b) => a.question.localeCompare(b.question));
    else if (sortMethod === 'difficulty') {
        const levels = { easy: 1, medium: 2, hard: 3 };
        state.filteredQuestions.sort((a, b) => levels[a.difficulty] - levels[b.difficulty]);
    }
    state.currentIndex = 0;
    renderPrompt();
};

const renderPrompt = () => {
    if (state.filteredQuestions.length === 0) {
        activateView('empty');
        return;
    }

    activateView('quiz');
    clearQuestionTimer();
    state.hasAnswered = false;
    UI.btnNext.classList.add('hidden');
    UI.optList.replaceChildren();
    
    const curr = state.filteredQuestions[state.currentIndex];
    state.questionStartTime = performance.now();

    UI.qCategory.textContent = curr.category;
    UI.qDifficulty.textContent = curr.difficulty;
    UI.scoreDisp.textContent = state.score;
    UI.curNum.textContent = state.currentIndex + 1;
    UI.totNum.textContent = state.filteredQuestions.length;
    UI.qText.textContent = curr.question;

    curr.answers.map(ansText => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.setAttribute('aria-disabled', 'false');
        const keycap = document.createElement('span');
        keycap.className = 'option-keycap';
        keycap.setAttribute('aria-hidden', 'true');
        keycap.textContent = UI.optList.children.length < 4 ? String(UI.optList.children.length + 1) : String.fromCharCode(65 + UI.optList.children.length - 4);
        const label = document.createElement('span');
        label.className = 'option-label';
        label.textContent = ansText;
        btn.append(keycap, label);
        btn.onclick = () => registerClick(ansText, btn);
        UI.optList.appendChild(btn);
        return ansText;
    });

    const enoughOptions = curr.answers.length >= 4;
    UI.lifeline.disabled = !state.lifelineAvailable || !enoughOptions;
    UI.lifeline.setAttribute('aria-disabled', String(UI.lifeline.disabled));
    UI.lifeline.setAttribute('aria-pressed', String(!state.lifelineAvailable));
    UI.lifeline.classList.toggle('opacity-50', UI.lifeline.disabled);
    UI.timerRing.style.strokeDasharray = String(TIMER_CIRCUMFERENCE);
    UI.timerRing.style.strokeDashoffset = '0';
    startQuestionTimer();

    const progress = ((state.currentIndex + 1) / state.filteredQuestions.length) * 100;
    if (UI.progressBar) UI.progressBar.style.width = progress + '%';
};

const registerClick = (chosenAns, elementClicked, timedOut = false) => {
    if (state.hasAnswered) return;
    state.hasAnswered = true;
    clearQuestionTimer();

    const curr = state.filteredQuestions[state.currentIndex];
    const correct = !timedOut && chosenAns === curr.correctAnswer;
    state.currentStreak = correct ? state.currentStreak + 1 : 0;
    state.bestStreak = Math.max(state.bestStreak, state.currentStreak);
    const multiplier = state.currentStreak >= 5 ? 2 : state.currentStreak >= 3 ? 1.5 : 1;
    state.answerHistory.push({ category: curr.category, difficulty: curr.difficulty, isCorrect: correct, timeTakenMs: timedOut ? TIMER_DURATION_MS : Math.round(performance.now() - state.questionStartTime), multiplier });
    updateStreakBadge();
    const resultMessage = timedOut ? `Time is up. The correct answer is ${curr.correctAnswer}.` : correct ? `Correct answer. Streak ${state.currentStreak}.` : `Incorrect. The correct answer is ${curr.correctAnswer}.`;
    announce(multiplier > 1 && correct ? `${resultMessage} ${multiplier} times streak multiplier activated.` : resultMessage);

    if (correct) {
        state.score += ({ easy: 10, medium: 20, hard: 30 }[curr.difficulty] || 0) * multiplier;
        UI.scoreDisp.textContent = state.score;
    }

    Array.from(UI.optList.children).map(btnElm => {
        const textVal = btnElm.querySelector('.option-label')?.textContent || btnElm.textContent;
        btnElm.disabled = true;

        if (textVal === curr.correctAnswer) {
            btnElm.classList.add('correct');
            if (timedOut) btnElm.classList.add('timed-out-reveal');
        } else if (textVal === chosenAns && !correct) {
            btnElm.classList.add('incorrect');
        } else {
            btnElm.style.opacity = '0.4';
        }
        return btnElm;
    });

    UI.btnNext.classList.remove('hidden');
    const atEnd = state.currentIndex === state.filteredQuestions.length - 1;
    UI.btnNext.textContent = atEnd ? "Finish & Play Again" : "Next Question";
};

const renderAnalytics = () => {
    const history = state.answerHistory;
    if (!state.roundRecorded && history.length) {
        state.roundRecorded = true;
        lifetimeStats.gamesPlayed += 1;
        lifetimeStats.totalAnswered += history.length;
        lifetimeStats.totalCorrect += history.filter(answer => answer.isCorrect).length;
        lifetimeStats.bestStreak = Math.max(lifetimeStats.bestStreak, state.bestStreak);
        history.forEach(answer => {
            const stats = lifetimeStats.categoryStats[answer.category] || { correct: 0, total: 0 };
            stats.total += 1;
            if (answer.isCorrect) stats.correct += 1;
            lifetimeStats.categoryStats[answer.category] = stats;
        });
        try { localStorage.setItem(STATS_KEY, JSON.stringify(lifetimeStats)); } catch (error) { console.warn('Could not save lifetime stats.', error); }
    }
    const weightedScore = history.reduce((sum, answer) => sum + (answer.isCorrect ? ({ easy: 10, medium: 20, hard: 30 }[answer.difficulty] || 0) * answer.multiplier : 0), 0);
    const averageSeconds = history.length ? history.reduce((sum, answer) => sum + answer.timeTakenMs, 0) / history.length / 1000 : 0;
    const categories = history.reduce((summary, answer) => {
        const entry = summary[answer.category] || { total: 0, correct: 0 };
        entry.total += 1;
        if (answer.isCorrect) entry.correct += 1;
        summary[answer.category] = entry;
        return summary;
    }, {});
    const flawless = history.length > 0 && history.every(answer => answer.isCorrect);
    const hardAnswers = history.filter(answer => answer.difficulty === 'hard');
    const hardcore = hardAnswers.length > 0 && hardAnswers.every(answer => answer.isCorrect);
    const speedDemon = history.some(answer => answer.timeTakenMs <= 5000);
    UI.analyticsScore.textContent = `${weightedScore} points`;
    UI.analyticsTime.textContent = `${averageSeconds.toFixed(1)} seconds`;
    UI.analyticsAccuracy.replaceChildren();
    Object.entries(categories).forEach(([category, data]) => {
        const row = document.createElement('li');
        row.textContent = `${category}: ${Math.round((data.correct / data.total) * 100)}% (${data.correct}/${data.total})`;
        UI.analyticsAccuracy.appendChild(row);
    });
    const badges = [flawless && 'Flawless Victory', hardcore && 'Hardcore Challenger', speedDemon && 'Speed Demon'].filter(Boolean);
    UI.analyticsBadges.textContent = `${badges.length ? badges.join(' · ') : 'No badges this round'} · Best streak: ${state.bestStreak}`;
    announce(`Round complete. ${history.length} questions answered. Score ${weightedScore} points. Best streak ${state.bestStreak}.`);
    activateView('analytics');
};

const networkFetch = async () => {
    clearQuestionTimer();
    if (Date.now() < cooldownUntil || fetchInProgress) return;
    fetchInProgress = true;
    activateView('loading');
    state.score = 0;
    state.currentIndex = 0;
    const catId = UI.catSel.value;
    state.answerHistory = [];
    state.roundRecorded = false;
    state.currentStreak = 0;
    state.bestStreak = 0;
    state.lifelineAvailable = true;
    updateStreakBadge();
    UI.lifeline.disabled = false;
    UI.lifeline.setAttribute('aria-disabled', 'false');
    UI.lifeline.setAttribute('aria-pressed', 'false');
    const cachedBatch = () => {
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
            return cached?.category === catId && Array.isArray(cached.questions) ? cached.questions : null;
        } catch { return null; }
    };
    try {
        const token = await getToken();
        const params = new URLSearchParams({ amount: '10', token });
        if (catId !== 'any') params.set('category', catId);
        const req = await fetch(`https://opentdb.com/api.php?${params}`);
        if (!req.ok) throw new Error('HTTP connection failed');
        const data = await req.json();
        if (data.response_code === 4) {
            const fresh = await getToken(true);
            params.set('token', fresh);
            const retry = await fetch(`https://opentdb.com/api.php?${params}`);
            const retried = await retry.json();
            if (retried.response_code !== 0 || !retried.results?.length) throw new Error('No trivia questions returned for this selection.');
            data.results = retried.results;
        } else if (data.response_code === 5) {
            startRateLimitCooldown();
            throw new Error('OpenTDB rate limit reached.');
        } else if (data.response_code !== 0 || !data.results?.length) {
            throw new Error('No trivia questions returned for this selection.');
        }
        state.allQuestions = data.results.map(transformQuestion);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ category: catId, questions: state.allQuestions })); } catch {}
        evaluatePipeline();
    } catch (err) {
        console.error(err);
        const cached = cachedBatch();
        if (cached) { state.allQuestions = cached; evaluatePipeline(); return; }
        UI.errMsg.textContent = err.message || 'Failed to load questions. Please retry.';
        activateView('error');
    } finally {
        fetchInProgress = false;
        if (Date.now() >= cooldownUntil) setFetchControlsDisabled(false);
    }
};

const renderLifetimeStats = () => {
    UI.lifetimeGames.textContent = lifetimeStats.gamesPlayed;
    UI.lifetimeAccuracy.textContent = `${lifetimeStats.totalAnswered ? Math.round(lifetimeStats.totalCorrect / lifetimeStats.totalAnswered * 100) : 0}%`;
    UI.lifetimeStreak.textContent = lifetimeStats.bestStreak;
    const topCategory = Object.entries(lifetimeStats.categoryStats).sort((a, b) => {
        const accuracyA = a[1].total ? a[1].correct / a[1].total : 0;
        const accuracyB = b[1].total ? b[1].correct / b[1].total : 0;
        return accuracyB - accuracyA || b[1].total - a[1].total;
    })[0];
    UI.lifetimeCategory.textContent = topCategory ? `${topCategory[0]} (${Math.round(topCategory[1].correct / topCategory[1].total * 100)}%)` : '—';
};

const openStatsModal = () => {
    renderLifetimeStats();
    UI.statsModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    UI.statsClose.focus();
};
const closeStatsModal = () => {
    UI.statsModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    UI.statsOpen.focus();
};

const injectTriggers = () => {
    UI.themeT.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark');
    });

    UI.catSel.addEventListener('change', networkFetch);
    UI.btnRetry.addEventListener('click', networkFetch);
    UI.btnPlayAgain.addEventListener('click', networkFetch);
    UI.timedToggle.addEventListener('click', () => {
        state.timedMode = !state.timedMode;
        UI.timedToggle.setAttribute('aria-pressed', String(state.timedMode));
        UI.timedToggle.setAttribute('aria-label', `Timed Mode ${state.timedMode ? 'on' : 'off'}`);
        UI.timedToggle.textContent = `Timed Mode: ${state.timedMode ? 'On' : 'Off'}`;
        if (state.filteredQuestions.length && !state.hasAnswered) {
            state.questionStartTime = performance.now();
            startQuestionTimer();
        }
    });
    UI.lifeline.addEventListener('click', useLifeline);
    UI.statsOpen.addEventListener('click', openStatsModal);
    UI.statsClose.addEventListener('click', closeStatsModal);
    UI.statsModal.addEventListener('click', event => { if (event.target === UI.statsModal) closeStatsModal(); });
    UI.statsReset.addEventListener('click', () => {
        if (!window.confirm('Reset all lifetime Quiz Master stats? This cannot be undone.')) return;
        lifetimeStats = emptyLifetimeStats();
        localStorage.removeItem(STATS_KEY);
        renderLifetimeStats();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !UI.statsModal.classList.contains('hidden')) { closeStatsModal(); return; }
        if (!UI.statsModal.classList.contains('hidden')) return;
        const tag = document.activeElement?.tagName;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
        if (/^[1-4]$/.test(event.key) || /^[a-d]$/i.test(event.key)) {
            if (state.hasAnswered || !state.filteredQuestions.length) return;
            const index = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : event.key.toUpperCase().charCodeAt(0) - 65;
            const enabled = Array.from(UI.optList.children).filter(button => !button.disabled);
            const target = enabled[index];
            if (target) { event.preventDefault(); target.click(); }
            return;
        }
        if ((event.key === 'Enter' || event.code === 'Space') && state.hasAnswered && !UI.btnNext.disabled) {
            event.preventDefault();
            UI.btnNext.click();
        }
    });

    [UI.searchInput, UI.diffSel, UI.sortSel].map(node => {
        node.addEventListener('input', evaluatePipeline);
        return node;
    });

    UI.btnNext.addEventListener('click', () => {
        if (state.currentIndex < state.filteredQuestions.length - 1) {
            state.currentIndex += 1;
            renderPrompt();
        } else {
            renderAnalytics();
        }
    });
};

const AppStart = () => {
    hydrateCategories();
    renderLifetimeStats();
    injectTriggers();
    networkFetch();
};

window.addEventListener('DOMContentLoaded', AppStart);
