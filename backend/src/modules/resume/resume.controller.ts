import { Request, Response } from "express";
import { resumeService } from "./resume.service";
import { safeContentDisposition } from "@modules/profile/upload/fileSignature";

export const resumeController = {
  async upload(req: Request, res: Response) {
    if (!req.file) {
      return res.status(400).json({ success: false, error: { code: "NO_FILE", message: "Please select a resume file to upload" } });
    }
    const resume = await resumeService.uploadResume(req.user!.sub, req.file);
    res.status(201).json({
      success: true,
      data: { resume },
      message: "Resume uploaded and processed successfully",
    });
  },

  async getAll(req: Request, res: Response) {
    const resumes = await resumeService.getUserResumes(req.user!.sub);
    res.status(200).json({ success: true, data: { resumes } });
  },

  async getById(req: Request, res: Response) {
    const resume = await resumeService.getResumeById(req.user!.sub, req.params.id);
    res.status(200).json({ success: true, data: { resume } });
  },

  async getPrimary(req: Request, res: Response) {
    const resume = await resumeService.getPrimaryResume(req.user!.sub);
    res.status(200).json({ success: true, data: { resume } });
  },

  async setPrimary(req: Request, res: Response) {
    const resume = await resumeService.setPrimaryResume(req.user!.sub, req.params.id);
    res.status(200).json({ success: true, data: { resume }, message: "Primary resume updated" });
  },

  async download(req: Request, res: Response) {
    const { stream, meta } = await resumeService.downloadResumeStream(req.user!.sub, req.params.id);
    res.setHeader("Content-Type", meta.mimeType);
    res.setHeader("Content-Disposition", safeContentDisposition(meta.originalName));
    stream.pipe(res);
  },

  async delete(req: Request, res: Response) {
    await resumeService.deleteResume(req.user!.sub, req.params.id);
    res.status(200).json({ success: true, message: "Resume deleted successfully" });
  },

  async updateSections(req: Request, res: Response) {
    const resume = await resumeService.updateParsedSections(req.user!.sub, req.params.id, req.body);
    res.status(200).json({ success: true, data: { resume }, message: "Resume sections updated" });
  },

  async compare(req: Request, res: Response) {
    const { versionAId, versionBId } = req.body;
    if (!versionAId || !versionBId) {
      return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "versionAId and versionBId are required" } });
    }
    const result = await resumeService.compareResumes(req.user!.sub, versionAId, versionBId);
    res.status(200).json({ success: true, data: { comparison: result } });
  },

  async getAnalytics(req: Request, res: Response) {
    const data = await resumeService.getResumeAnalytics(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async tailor(req: Request, res: Response) {
    const { jobId } = req.body;
    if (!jobId || typeof jobId !== "string") {
      return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "jobId is required" } });
    }
    const data = await resumeService.tailorForJob(req.user!.sub, req.params.id, jobId);
    res.status(200).json({ success: true, data });
  },
};
