import {
  FINAL_QUIZ_PASSING_SCORE,
  createFinalQuizAttempt,
  finalQuizTopics,
  scoreFinalQuiz,
} from '../game/finalQuizContent.js';
import { decorateHeading } from '../icons/iconSystem.js';
import { createNavigationPanel } from '../panels/navigationPanel.js';
import {
  loadProgress,
  markMissionCompleted,
} from '../panels/missionCardPanel.js';
import { renderPlaceholderPage } from './placeholderPage.js';

export const FINAL_QUIZ_REQUIRED_MISSIONS = Object.freeze([
  'syn-flood',
  'udp-flood',
  'http-flood',
  'dns-amplification',
]);

export function isFinalQuizUnlocked(progress) {
  if (progress?.allLevelsUnlocked === true) return true;
  return FINAL_QUIZ_REQUIRED_MISSIONS.every(
    (missionId) => progress?.completedMissionIds?.includes(missionId),
  );
}

export function saveFinalQuizResult(result) {
  // A failed retry never removes a previously saved completion.
  if (result.passed) return markMissionCompleted('final-mission');
  return loadProgress();
}

function createTopicSummary(result) {
  const list = document.createElement('dl');
  list.className = 'quiz-topic-summary';
  finalQuizTopics.forEach((topic) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = topic.label;
    description.textContent = `${result.topicScores[topic.id]}/${result.topicTotals[topic.id]}`;
    row.append(term, description);
    list.append(row);
  });
  return list;
}

function createAnswerReview(result) {
  const section = document.createElement('section');
  section.className = 'panel quiz-review';
  section.hidden = true;
  section.innerHTML = '<h2>Answer Review</h2><ol class="quiz-review__list"></ol>';
  const heading = section.querySelector('h2');
  heading.tabIndex = -1;
  decorateHeading(heading, 'clipboard-list');
  const list = section.querySelector('.quiz-review__list');
  result.review.forEach((item) => {
    const entry = document.createElement('li');
    entry.className = item.isCorrect ? 'quiz-review__item is-correct' : 'quiz-review__item is-incorrect';
    const question = document.createElement('h3');
    const outcome = document.createElement('p');
    const selected = document.createElement('p');
    const correct = document.createElement('p');
    const explanation = document.createElement('p');
    question.textContent = item.question.prompt;
    outcome.className = 'quiz-review__outcome';
    outcome.textContent = item.isCorrect ? 'Correct' : 'Incorrect';
    selected.innerHTML = '<strong>Your answer:</strong> ';
    selected.append(item.selectedChoice?.text ?? 'No answer selected');
    correct.innerHTML = '<strong>Correct answer:</strong> ';
    correct.append(item.correctChoice.text);
    explanation.className = 'quiz-review__explanation';
    explanation.textContent = item.question.explanation;
    entry.append(question, outcome, selected, correct, explanation);
    list.append(entry);
  });
  return section;
}

export function renderFinalQuizPage({ random = Math.random } = {}) {
  const progress = loadProgress();
  if (!isFinalQuizUnlocked(progress)) {
    return renderPlaceholderPage(
      'Final Knowledge Challenge Locked',
      'Complete all four FloodWatch missions before starting the final challenge.',
    );
  }

  const page = document.createElement('div');
  const main = document.createElement('main');
  main.className = 'page-layout final-quiz-page';
  page.append(createNavigationPanel(), main);

  let attempt = [];
  let answers = new Map();
  let checkedQuestionIds = new Set();
  let currentQuestionIndex = 0;

  function renderIntroduction() {
    main.innerHTML = `
      <section class="panel quiz-introduction" aria-labelledby="quiz-title">
        <header>
          <h1 id="quiz-title">Final Knowledge Challenge</h1>
          <p>Test what you've learned about network communication, denial-of-service attacks, and mitigation strategies across all four FloodWatch missions.</p>
        </header>
        <dl class="quiz-facts">
          <div><dt>Questions</dt><dd>11</dd></div>
          <div><dt>Topics</dt><dd>4</dd></div>
          <div><dt>Required to Pass</dt><dd>70%</dd></div>
          <div><dt>Attempts</dt><dd>Unlimited</dd></div>
        </dl>
        <button class="button--primary" type="button" data-action="start-quiz">Start Challenge</button>
      </section>
    `;
    decorateHeading(main.querySelector('#quiz-title'), 'trophy', { size: 26 });
    main.querySelector('[data-action="start-quiz"]').addEventListener('click', startAttempt);
  }

  function renderQuestion({ focusFeedback = false } = {}) {
    const item = attempt[currentQuestionIndex];
    const selectedChoiceId = answers.get(item.id) ?? null;
    const isChecked = checkedQuestionIds.has(item.id);
    const isCorrect = selectedChoiceId === item.correctChoiceId;
    const isLastQuestion = currentQuestionIndex === attempt.length - 1;
    main.innerHTML = `
      <section class="panel quiz-question" aria-labelledby="quiz-question-title">
        <div class="quiz-question__progress-copy">Question ${currentQuestionIndex + 1} of ${attempt.length}</div>
        <progress max="${attempt.length}" value="${currentQuestionIndex + 1}" aria-label="Quiz progress"></progress>
        <form>
          <fieldset>
            <legend id="quiz-question-title"></legend>
            <div class="quiz-answer-choices"></div>
          </fieldset>
          <div class="quiz-question__feedback" role="status" ${isChecked ? '' : 'hidden'}></div>
          <div class="quiz-question__actions">
            <button class="button--secondary" type="button" data-action="previous" ${currentQuestionIndex === 0 ? 'disabled' : ''}>Previous</button>
            <button class="button--primary" type="submit" ${selectedChoiceId ? '' : 'disabled'}>${isChecked ? (isLastQuestion ? 'View Results' : 'Next Question') : 'Check Answer'}</button>
          </div>
        </form>
      </section>
    `;
    main.querySelector('#quiz-question-title').textContent = item.prompt;
    main.querySelector('#quiz-question-title').tabIndex = -1;
    const choices = main.querySelector('.quiz-answer-choices');
    item.choices.forEach((choice) => {
      const label = document.createElement('label');
      label.className = 'quiz-answer-choice';
      const input = document.createElement('input');
      const text = document.createElement('span');
      input.type = 'radio';
      input.name = 'quiz-answer';
      input.value = choice.id;
      input.checked = choice.id === selectedChoiceId;
      input.disabled = isChecked;
      text.textContent = choice.text;
      label.append(input, text);
      if (isChecked && choice.id === item.correctChoiceId) {
        label.classList.add('is-correct');
        const indicator = document.createElement('strong');
        indicator.className = 'quiz-answer-choice__result';
        indicator.textContent = 'Correct answer';
        label.append(indicator);
      } else if (isChecked && choice.id === selectedChoiceId) {
        label.classList.add('is-incorrect');
        const indicator = document.createElement('strong');
        indicator.className = 'quiz-answer-choice__result';
        indicator.textContent = 'Your answer';
        label.append(indicator);
      }
      choices.append(label);
    });
    const feedback = main.querySelector('.quiz-question__feedback');
    if (isChecked) {
      feedback.classList.add(isCorrect ? 'is-correct' : 'is-incorrect');
      feedback.innerHTML = `<strong>${isCorrect ? 'Correct!' : 'Incorrect.'}</strong><p></p>`;
      feedback.querySelector('p').textContent = item.explanation;
      feedback.tabIndex = -1;
    }
    const form = main.querySelector('form');
    const submitButton = form.querySelector('[type="submit"]');
    form.addEventListener('change', (event) => {
      if (event.target.name !== 'quiz-answer') return;
      answers.set(item.id, event.target.value);
      submitButton.disabled = false;
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!answers.has(item.id)) return;
      // Show feedback before allowing the player to move to the next question.
      if (!isChecked) {
        checkedQuestionIds.add(item.id);
        renderQuestion({ focusFeedback: true });
      } else if (isLastQuestion) renderResults();
      else {
        currentQuestionIndex += 1;
        renderQuestion();
      }
    });
    main.querySelector('[data-action="previous"]').addEventListener('click', () => {
      if (currentQuestionIndex === 0) return;
      currentQuestionIndex -= 1;
      renderQuestion();
    });
    if (focusFeedback) feedback.focus();
    else main.querySelector('#quiz-question-title').focus();
  }

  function startAttempt() {
    // Each attempt gets a fresh answer order and empty score.
    attempt = createFinalQuizAttempt(random);
    answers = new Map();
    checkedQuestionIds = new Set();
    currentQuestionIndex = 0;
    renderQuestion();
    window.scrollTo(0, 0);
  }

  function renderResults() {
    // Scores the full attempt and saves progress only when it passes.
    const result = scoreFinalQuiz(attempt, answers);
    saveFinalQuizResult(result);
    main.replaceChildren();
    const results = document.createElement('section');
    results.className = `panel quiz-results ${result.passed ? 'is-passing' : 'is-not-passing'}`;
    results.innerHTML = `
      <header>
        <p class="quiz-results__status">${result.passed ? 'Challenge passed' : 'More review recommended'}</p>
        <h1>${result.passed ? 'Final Knowledge Challenge Completed!' : 'Keep Practicing!'}</h1>
        <p>${result.passed ? 'You demonstrated a strong understanding of the networking concepts and defenses covered throughout FloodWatch.' : `Review the topics below and try again. A score of ${FINAL_QUIZ_PASSING_SCORE}/${result.total} is required to pass.`}</p>
      </header>
      <div class="quiz-score" aria-label="Final score">
        <strong>${result.score}/${result.total}</strong>
        <span>${result.percentage}% correct</span>
      </div>
      <section class="quiz-topic-performance" aria-labelledby="topic-performance-title">
        <h2 id="topic-performance-title">Performance by Topic</h2>
      </section>
      ${result.passed ? `<section class="quiz-recap" aria-labelledby="quiz-recap-title">
        <h2 id="quiz-recap-title">Attack Recap</h2>
        <ul>
          <li><strong>SYN Flood:</strong> Exhausts TCP connection-establishment resources.</li>
          <li><strong>UDP Flood:</strong> Overwhelms a network with excessive direct UDP traffic.</li>
          <li><strong>HTTP Flood:</strong> Overwhelms application processing with excessive HTTP requests.</li>
          <li><strong>DNS Amplification:</strong> Uses spoofed queries and third-party DNS resolvers to generate amplified traffic toward a victim.</li>
        </ul>
      </section>` : ''}
      <div class="quiz-results__actions">
        <button class="button--primary" type="button" data-action="retry">${result.passed ? 'Retake Challenge' : 'Retry Challenge'}</button>
        <button class="button--secondary" type="button" data-action="review">Review Answers</button>
        <button class="button--secondary" type="button" data-action="home">Return to Home</button>
      </div>
    `;
    decorateHeading(results.querySelector('h1'), result.passed ? 'trophy' : 'lightbulb', { size: 26 });
    results.querySelector('h1').tabIndex = -1;
    results.querySelector('.quiz-topic-performance').append(createTopicSummary(result));
    const review = createAnswerReview(result);
    main.append(results, review);
    results.querySelector('[data-action="retry"]').addEventListener('click', startAttempt);
    results.querySelector('[data-action="review"]').addEventListener('click', (event) => {
      review.hidden = !review.hidden;
      event.currentTarget.textContent = review.hidden ? 'Review Answers' : 'Hide Review';
      if (!review.hidden) {
        review.scrollIntoView({ behavior: 'smooth', block: 'start' });
        review.querySelector('h2').focus();
      }
    });
    results.querySelector('[data-action="home"]').addEventListener('click', () => {
      window.location.hash = 'home';
    });
    window.scrollTo(0, 0);
    results.querySelector('h1').focus();
  }

  renderIntroduction();
  return page;
}
