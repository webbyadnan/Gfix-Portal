# Core Purpose & Executive Summary

**What primary real-world problem does this application solve?**
This application serves as a comprehensive, centralized internal operations and workplace management portal. It solves the fragmentation of company processes by unifying task management, human resources (attendance, leave, and performance reviews), internal communications, and IT/Operational support into a single ecosystem. It eliminates the need for disparate tools for chatting, tracking project milestones, requesting time off, and seeking internal help.

**Who are the primary end users, and in what physical/operational environment do they use it?**
The primary end users are the company's internal staff, ranging from the Chief Executive Officer to individual contributors. It is used in a standard office or remote-work environment where employees need to clock in, collaborate on projects, execute day-to-day tasks, communicate with their departments, and interact with the Operations Management team.

---

# Real-World Domain Logic & Rules

**Describe the real-world operational workflows the software manages from start to finish.**
- **Daily Attendance:** Employees clock in at the start of their workday and clock out at the end, providing a system of record for their daily presence.
- **Task Lifecycle:** Work is assigned to an individual with a specific priority and deadline. The employee works on the task, marks it as pending approval upon completion, and the assigning manager reviews it to mark it as definitively done. Employees earn internal "points" for completed tasks.
- **Project Execution:** Large initiatives are broken down into distinct phases. Within each phase, specific project tasks are assigned. Project progress is tracked as these phase-specific tasks advance toward completion.
- **Time-Off Requests:** Employees submit leave requests (sick, vacation, personal) specifying dates and reasons. These requests enter an approval queue for the Operations Manager to review, approve, or reject.
- **Performance Evaluation:** Periodic performance reviews are conducted between reviewers (managers) and reviewees (employees) over designated time periods, resulting in a finalized score and recorded feedback.
- **Internal Support Helpdesk:** Employees facing portal issues, HR discrepancies, or general questions raise support tickets. These tickets are claimed by operational staff, investigated, communicated over via live chat, and eventually closed.
- **Creative Generation:** Employees use a designated "Creative Studio" to run AI generation jobs based on text prompts, managing the resulting assets for company use.

**What operational rules, constraints, or business validations does the app enforce behind the scenes?**
- **Hierarchical Approvals:** Tasks cannot simply be marked "Done" by the assignee; they must go through a "Pending Approval" state for a manager to validate the work.
- **Role-Based Scoping:** Only specific appointed roles (Operations Manager, Sub-OM) can send organization-wide announcements, review leave requests, or access certain operational dashboards. 
- **Departmental Boundaries:** Employees belong to specific departments, which natively scopes their default communication channels and co-leadership authority.
- **Support Queue Isolation:** Support Agents are strictly limited to viewing and resolving support tickets without gaining broader operational privileges.
- **Account Activity:** The system automatically warns and suspends accounts that exhibit prolonged inactivity, except for CEO/MD, OM/Sub-OM, and Support Agent accounts.

---

# Key Features & Functional Capabilities

- **Workforce Coordination:** Assigning, tracking, commenting on, and attaching files to individual or project-based tasks.
- **Time & Attendance Tracking:** Logging daily check-ins and check-outs.
- **Leave Management:** Requesting and processing employee time off.
- **Performance Management:** Conducting structured employee evaluations with scoring.
- **Corporate Communications:** Distributing organization-wide announcements and facilitating direct messaging, department-wide chats, and project-specific channels.
- **Internal Ticketing:** Raising, claiming, discussing, and resolving internal support inquiries.
- **Gamification & Leaderboards:** Awarding points for task completion to encourage productivity.
- **Creative Operations:** Submitting prompts for AI asset generation and tracking job statuses.

---

# Information & Operational Flow

**How does information enter the system, move through distinct operational stages, and result in real-world outcomes?**
1. **Initiation:** Information enters via manual employee input (e.g., clocking in, sending a chat, requesting leave) or top-down management action (e.g., creating a project, assigning a task).
2. **Progression:** The data moves into actionable states. A leave request sits in the OM's queue; a task lands on an employee's dashboard; a support ticket appears in the helpdesk waiting room.
3. **Collaboration & Iteration:** Users interact with the ongoing item. Employees comment on tasks and upload attachments. Support agents and employees chat back and forth within a ticket.
4. **Resolution (Real-World Outcome):** A definitive action is taken by an authoritative role. The Operations Manager approves the leave (the employee legally takes the day off); the Leader approves the task (the work is deployed/finalized and points are awarded); the Support Agent closes the ticket (the employee's issue is resolved).

---

# Key Stakeholders & User Roles

- **Chief Executive Officer (CEO):** Holds absolute oversight. Creates major projects and has the exclusive authority to appoint specialized operational roles (OM, Sub-OM, Support Agent).
- **Managing Director (MD):** Provides high-level operational oversight alongside the CEO.
- **Operations Manager (OM):** The administrative backbone. Handles leave request approvals, manages organization-wide emails and notifications, and oversees the support ticketing queue.
- **Sub-Operations Manager (Sub-OM):** Assists the OM with operational duties and support tickets, but does not have the authority to approve or reject employee leave requests.
- **Leader:** Manages a specific department. Responsible for assigning tasks, reviewing submitted work, and conducting performance reviews for their team.
- **Co-Leader:** A deputized role within a department that shares task-management responsibilities (assigning and approving tasks) but lacks the broader HR and project powers of a full Leader.
- **Team Member:** The standard individual contributor. Focuses on executing assigned tasks, logging daily attendance, communicating with peers, and submitting necessary HR/support requests.
- **Support Agent:** A specialized, isolated role dedicated solely to answering and resolving internal support tickets, ensuring employees receive help even if the OM team is unavailable.
