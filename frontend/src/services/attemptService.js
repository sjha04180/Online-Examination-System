import apiClient from './api';

/**
 * Extracts optional structured backend error code from the shared Axios error shape.
 */
export function getApiErrorCode(error) {
  return error?.raw?.response?.data?.code || null;
}

export async function fetchEligibleExams() {
  return apiClient.get('/attempts/exams');
}

export async function fetchEligibleExamDetails(examId) {
  return apiClient.get(`/attempts/exams/${encodeURIComponent(examId)}`);
}

export async function fetchMyAttempts() {
  return apiClient.get('/attempts');
}

export async function startOrResumeExamAttempt(examId) {
  return apiClient.post('/attempts', { examId });
}

export async function fetchAttemptById(attemptId) {
  return apiClient.get(`/attempts/${encodeURIComponent(attemptId)}`);
}

export async function saveAnswer({
  attemptId,
  questionId,
  selectedOptionIndexes = [],
  textResponse = '',
}) {
  return apiClient.put('/answers', {
    attemptId,
    questionId,
    selectedOptionIndexes,
    textResponse,
  });
}

export async function submitExamAttempt(attemptId) {
  return apiClient.post(`/attempts/${encodeURIComponent(attemptId)}/submit`);
}
