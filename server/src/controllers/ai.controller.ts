import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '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';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

export async function summarizeTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params;

    // Fetch task details including comments
    const task = await prisma.task.findUnique({
      where: { id: taskId as string },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { name: true } } }
        },
        assignee: { select: { name: true } },
        createdBy: { select: { name: true } }
      }
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    // Build the prompt context
    let context = `Task Title: ${task.title}\n`;
    context += `Status: ${task.status}\n`;
    context += `Assigned To: ${(task as any).assignee?.name || 'Unassigned'}\n`;
    context += `Created By: ${(task as any).createdBy?.name || 'Unknown'}\n`;
    context += `Description: ${task.description || 'No description provided.'}\n\n`;

    if ((task as any).comments && (task as any).comments.length > 0) {
      context += `Comments:\n`;
      (task as any).comments.forEach((c: any) => {
        context += `- ${c.author?.name || 'Unknown'}: ${c.body}\n`;
      });
    }

    const prompt = `You are a helpful AI assistant for a project management portal. Please provide a concise summary of the following task and suggest 2-3 logical next steps or actions based on its current status and comments. Keep your response brief and formatted in markdown.\n\n${context}`;

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: 'You are an efficient task management assistant.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.5,
        max_tokens: 500
      })
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Groq API Error:', errorData);
      res.status(502).json({ message: 'Failed to communicate with AI provider.' });
      return;
    }

    const data = await response.json() as any;
    const summary = data.choices?.[0]?.message?.content || 'No summary available.';

    res.json({ summary });
  } catch (err) {
    console.error('[ai/summarizeTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function askTaskQuestion(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params;
    const { question } = req.body;

    if (!question) {
      res.status(400).json({ message: 'Question is required.' });
      return;
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId as string },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { name: true } } }
        },
        assignee: { select: { name: true } },
        createdBy: { select: { name: true } }
      }
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    // Build the prompt context
    let context = `Task Title: ${task.title}\n`;
    context += `Status: ${task.status}\n`;
    context += `Description: ${task.description || 'No description provided.'}\n\n`;

    if ((task as any).comments && (task as any).comments.length > 0) {
      context += `Comments:\n`;
      (task as any).comments.forEach((c: any) => {
        context += `- ${c.author?.name || 'Unknown'}: ${c.body}\n`;
      });
    }

    const prompt = `You are an AI assistant helping a team member understand a specific task in their project management portal. Here is the task context:\n\n${context}\n\nThe user asks: "${question}"\n\nPlease answer the user's question directly based on the provided task context. Be concise and helpful.`;

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: 'You are a helpful task management assistant.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.5,
        max_tokens: 500
      })
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Groq API Error:', errorData);
      res.status(502).json({ message: 'Failed to communicate with AI provider.' });
      return;
    }

    const data = await response.json() as any;
    const answer = data.choices?.[0]?.message?.content || 'No answer available.';

    res.json({ answer });
  } catch (err) {
    console.error('[ai/askTaskQuestion]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
