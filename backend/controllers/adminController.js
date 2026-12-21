const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const adminService = require('../services/adminService');

const getStats = asyncHandler(async (req, res) => {
  const stats = await adminService.getPlatformStats();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Platform statistics retrieved',
    data: stats,
  });
});

const listExams = asyncHandler(async (req, res) => {
  const result = await adminService.listAllExamsForAdmin(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Exams retrieved',
    data: { exams: result.exams },
    pagination: result.pagination,
  });
});

const updateExamStatus = asyncHandler(async (req, res) => {
  const exam = await adminService.updateExamStatusAsAdmin(
    req.params.id,
    { status: req.body?.status },
    req.user,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Exam status updated to ${exam.status}`,
    data: { exam },
  });
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const result = await adminService.listAuditLogs(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Audit logs retrieved',
    data: { logs: result.logs },
    pagination: result.pagination,
  });
});

module.exports = {
  getStats,
  listExams,
  updateExamStatus,
  listAuditLogs,
};
