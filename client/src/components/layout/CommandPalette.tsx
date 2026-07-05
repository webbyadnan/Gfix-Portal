import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { Search, Home, Users, CheckSquare, Calendar, Building2, Bell, FileText, LayoutDashboard, Target } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import './CommandPalette.css';

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();

  // Toggle the menu when ⌘K is pressed
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };

    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  const runCommand = useCallback((command: () => void) => {
    setOpen(false);
    command();
  }, []);

  if (!user) return null;

  const rolePath = user.role.toLowerCase();

  return (
    <>
      <Command.Dialog open={open} onOpenChange={setOpen} label="Global Command Menu" className="cmdk-dialog">
        <div className="cmdk-dialog-header">
          <Search className="cmdk-search-icon" />
          <Command.Input placeholder="Type a command or search..." autoFocus />
        </div>
        <Command.List>
          <Command.Empty>No results found.</Command.Empty>

          <Command.Group heading="General">
            <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/dashboard`))}>
              <LayoutDashboard /> Dashboard
            </Command.Item>
            <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/tasks`))}>
              <CheckSquare /> My Tasks
            </Command.Item>
            <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/attendance`))}>
              <Calendar /> Attendance
            </Command.Item>
            <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/leave`))}>
              <Calendar /> Leave / PTO
            </Command.Item>
            <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/reviews`))}>
              <Target /> Reviews
            </Command.Item>
          </Command.Group>

          {(user.role === 'CEO' || user.role === 'LEADER') && (
            <Command.Group heading="Management">
              <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/announcements/new`))}>
                <Bell /> Create Announcement
              </Command.Item>
              <Command.Item onSelect={() => runCommand(() => navigate(`/${rolePath}/tasks/new`))}>
                <FileText /> Create Task
              </Command.Item>
            </Command.Group>
          )}

          {user.role === 'CEO' && (
            <Command.Group heading="Administration">
              <Command.Item onSelect={() => runCommand(() => navigate(`/ceo/departments`))}>
                <Building2 /> Manage Departments
              </Command.Item>
              <Command.Item onSelect={() => runCommand(() => navigate(`/ceo/people`))}>
                <Users /> Manage People
              </Command.Item>
            </Command.Group>
          )}

          <Command.Group heading="Communication">
            <Command.Item onSelect={() => runCommand(() => navigate(`/chat`))}>
              <Search /> Jump to Chat
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command.Dialog>
    </>
  );
}
