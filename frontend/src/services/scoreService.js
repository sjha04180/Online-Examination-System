import apiClient from './api';

export async function fetchReviewQueue(params = {}) {
  return apiClient.get('/scores/review-queue', { params });
}

export async function fetchReviewAttemptDetail(attemptId) {
  return apiClient.get(`/scores/review-queue/${encodeURIComponent(attemptId)}`);
}

export async function gradeDescriptiveAnswer(attemptId, questionId, payload) {
  return apiClient.put(
    `/scores/review-queue/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
    payload
  );
}

export async function computeScoreForAttempt(attemptId) {
  return apiClient.post(`/scores/attempt/${encodeURIComponent(attemptId)}/compute`);
}

export async function publishScore(scoreId, remarks = '') {
  return apiClient.post(`/scores/${encodeURIComponent(scoreId)}/publish`, { remarks });
}

export async function fetchStaffScores(params = {}) {
  return apiClient.get('/scores', { params });
}

export async function fetchMyResults() {
  return apiClient.get('/scores/me');
}

export async function fetchResultByAttempt(attemptId) {
  return apiClient.get(`/scores/attempt/${encodeURIComponent(attemptId)}`);
}

export async function fetchResultByScoreId(scoreId) {
  return apiClient.get(`/scores/${encodeURIComponent(scoreId)}`);
}
