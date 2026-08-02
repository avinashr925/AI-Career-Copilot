import { Request, Response } from "express";
import { jobTrackerService } from "./jobTracker.service";

export const jobTrackerController = {
  async create(req: Request, res: Response) {
    const job = await jobTrackerService.createJob(req.user!.sub, req.body);
    res.status(201).json({
      success: true,
      data: { job },
      message: "Job application added successfully",
    });
  },

  async list(req: Request, res: Response) {
    const { status, search, sort, page, limit } = req.query;

    const filters = {
      status: status ? String(status) : undefined,
      search: search ? String(search) : undefined,
    };

    const options = {
      sort: sort ? String(sort) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    };

    const result = await jobTrackerService.listJobs(req.user!.sub, filters, options);

    res.status(200).json({
      success: true,
      data: {
        jobs: result.jobs,
        total: result.total,
        page: options.page || 1,
        limit: options.limit || 50,
      },
    });
  },

  async getById(req: Request, res: Response) {
    const job = await jobTrackerService.getJobById(req.user!.sub, req.params.id);
    res.status(200).json({
      success: true,
      data: { job },
    });
  },

  async update(req: Request, res: Response) {
    const job = await jobTrackerService.updateJob(req.user!.sub, req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: { job },
      message: "Job application updated successfully",
    });
  },

  async delete(req: Request, res: Response) {
    await jobTrackerService.deleteJob(req.user!.sub, req.params.id);
    res.status(200).json({
      success: true,
      message: "Job application deleted successfully",
    });
  },
};
