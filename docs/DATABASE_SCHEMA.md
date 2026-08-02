# Database Schema Documentation

## Mongoose Collections & Models

### 1. User (`User.model.ts`)
- **Fields**: `_id`, `name`, `email`, `passwordHash`, `provider`, `role`, `isEmailVerified`, `onboarding` object, `avatarUrl`, `createdAt`, `updatedAt`.
- **Indexes**: `email` (unique).

### 2. Resume (`Resume.model.ts`)
- **Fields**: `_id`, `userId`, `title`, `version`, `isPrimary`, `fileMeta`, `rawText`, `parsedSections`, `status`, `createdAt`, `updatedAt`.
- **Indexes**: `userId` (single), `{ userId: 1, version: -1 }` (compound).

### 3. ResumeAnalysis (`ResumeAnalysis.model.ts`)
- **Fields**: `_id`, `resumeId`, `targetRole`, `atsScore`, `scoreBreakdown`, `keywordAnalysis`, `recruiterImpact`, `suggestions`, `createdAt`.
- **Indexes**: `resumeId` (single).

### 4. InterviewSession (`InterviewSession.model.ts`)
- **Fields**: `_id`, `userId`, `category`, `title`, `status`, `questions` (array of responses), `overallScore`, `summaryFeedback`.
- **Indexes**: `userId` (single).

### 5. RagChat (`RagChat.model.ts`)
- **Fields**: `_id`, `userId`, `messages` (array of messages with inline citations), `createdAt`, `updatedAt`.
- **Indexes**: `userId` (single).

### 6. AuditLog (`AuditLog.model.ts`)
- **Fields**: `_id`, `action`, `actor`, `target`, `details`, `ipAddress`, `timestamp`.
- **Indexes**: `action`, `actor`, `timestamp` (descending).
