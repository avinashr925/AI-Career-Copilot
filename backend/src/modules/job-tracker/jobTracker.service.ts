import { JobApplication, IJobApplication } from "./models/JobApplication.model";
import { NotFoundError } from "@utils/AppError";

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const jobTrackerService = {
  async createJob(userId: string, input: any): Promise<IJobApplication> {
    const timelineEntry = {
      status: input.status || "wishlist",
      date: new Date(),
      notes: input.notes || "Application logged",
    };

    const job = await JobApplication.create({
      userId,
      ...input,
      timeline: [timelineEntry],
    });

    return job;
  },

  async listJobs(
    userId: string,
    filters: { status?: string; search?: string } = {},
    options: { sort?: string; page?: number; limit?: number } = {}
  ): Promise<{ jobs: IJobApplication[]; total: number }> {
    const query: any = { userId };

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.search) {
      const safeSearch = escapeRegExp(String(filters.search).trim().slice(0, 100));
      if (safeSearch) {
        query.$or = [
          { company: { $regex: safeSearch, $options: "i" } },
          { role: { $regex: safeSearch, $options: "i" } },
        ];
      }
    }

    const sortOption: any = {};
    if (options.sort === "interviewDate") {
      sortOption.interviewDate = 1;
    } else if (options.sort === "company") {
      sortOption.company = 1;
    } else {
      sortOption.createdAt = -1;
    }

    const page = Math.max(Number(options.page) || 1, 1);
    const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const [jobs, total] = await Promise.all([
      JobApplication.find(query).sort(sortOption).skip(skip).limit(limit),
      JobApplication.countDocuments(query),
    ]);

    return { jobs, total };
  },

  async getJobById(userId: string, jobId: string): Promise<IJobApplication> {
    const job = await JobApplication.findOne({ _id: jobId, userId });
    if (!job) {
      throw new NotFoundError("Job application not found");
    }
    return job;
  },

  async updateJob(userId: string, jobId: string, input: any): Promise<IJobApplication> {
    const job = await this.getJobById(userId, jobId);

    const oldStatus = job.status;
    const newStatus = input.status;

    // Apply basic fields
    if (input.company !== undefined) job.company = input.company;
    if (input.role !== undefined) job.role = input.role;
    if (input.salary !== undefined) job.salary = input.salary;
    if (input.location !== undefined) job.location = input.location;
    if (input.applicationUrl !== undefined) job.applicationUrl = input.applicationUrl;
    if (input.interviewDate !== undefined) job.interviewDate = input.interviewDate ? new Date(input.interviewDate) : undefined;
    if (input.notes !== undefined) job.notes = input.notes;

    if (newStatus && newStatus !== oldStatus) {
      job.status = newStatus;
      job.timeline.push({
        status: newStatus,
        date: new Date(),
        notes: input.notes || `Status updated to ${newStatus}`,
      });
    }

    await job.save();
    return job;
  },

  async deleteJob(userId: string, jobId: string): Promise<void> {
    const result = await JobApplication.deleteOne({ _id: jobId, userId });
    if (result.deletedCount === 0) {
      throw new NotFoundError("Job application not found");
    }
  },
};
