import React, { useEffect, useState } from 'react';
import { 
  CheckCircle2, 
  Circle, 
  Plus, 
  Trash2, 
  Calendar, 
  AlertCircle,
  Clock,
  ChevronRight,
  ChevronDown,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Task } from '../types';
import { format } from 'date-fns';
import { cn } from '../lib/utils';

export default function TaskBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const path = `users/${user.uid}/tasks`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const taskList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Task[];
      setTasks(taskList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return () => unsubscribe();
  }, []);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !newTaskTitle.trim()) return;

    const path = `users/${user.uid}/tasks`;
    try {
      await addDoc(collection(db, path), {
        userId: user.uid,
        title: newTaskTitle.trim(),
        description: '',
        completed: false,
        priority: 'medium',
        createdAt: serverTimestamp()
      });
      setNewTaskTitle('');
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const toggleTask = async (task: Task) => {
    const user = auth.currentUser;
    if (!user) return;

    const path = `users/${user.uid}/tasks/${task.id}`;
    try {
      await updateDoc(doc(db, path), {
        completed: !task.completed
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteTask = async (taskId: string) => {
    const user = auth.currentUser;
    if (!user) return;

    const path = `users/${user.uid}/tasks/${taskId}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const filteredTasks = tasks.filter(t => {
    if (filter === 'active') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] border-l border-[#222]">
      <div className="p-6 border-b border-[#222] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#00ff00]/10 rounded-lg flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-[#00ff00]" />
          </div>
          <h2 className="font-bold text-white uppercase tracking-widest text-sm">Task Manager</h2>
        </div>
        <div className="flex items-center gap-2">
          <select 
            value={filter}
            onChange={(e) => setFilter(e.target.value as any)}
            className="bg-[#111] border border-[#222] rounded-lg text-[10px] font-bold uppercase tracking-widest px-2 py-1 focus:outline-none focus:border-[#00ff00]"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="completed">Done</option>
          </select>
          <button 
            onClick={() => setIsAdding(true)}
            className="p-1.5 bg-[#00ff00] text-black rounded-lg hover:bg-[#00cc00] transition-all"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <AnimatePresence>
          {isAdding && (
            <motion.form
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              onSubmit={addTask}
              className="p-4 bg-[#111] border border-[#00ff00]/30 rounded-xl space-y-3"
            >
              <input
                autoFocus
                type="text"
                placeholder="What needs to be done?"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="w-full bg-transparent border-none text-sm focus:outline-none text-white"
              />
              <div className="flex justify-end gap-2">
                <button 
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-white"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="text-[10px] font-bold uppercase tracking-widest text-[#00ff00] hover:underline"
                >
                  Add Task
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="space-y-2">
          {filteredTasks.map(task => (
            <motion.div
              key={task.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={cn(
                "group flex items-center gap-3 p-3 rounded-xl border transition-all",
                task.completed 
                  ? "bg-black/20 border-[#222] opacity-50" 
                  : "bg-[#111] border-[#222] hover:border-[#333]"
              )}
            >
              <button 
                onClick={() => toggleTask(task)}
                className={cn(
                  "flex-none w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                  task.completed 
                    ? "bg-[#00ff00] border-[#00ff00]" 
                    : "border-[#333] hover:border-[#00ff00]"
                )}
              >
                {task.completed && <CheckCircle2 className="w-3 h-3 text-black" />}
              </button>
              
              <div className="flex-1 min-w-0">
                <h4 className={cn(
                  "text-sm font-medium truncate",
                  task.completed && "line-through text-gray-600"
                )}>
                  {task.title}
                </h4>
                {task.dueDate && (
                  <div className="flex items-center gap-1 mt-1 text-[10px] text-gray-500">
                    <Clock className="w-3 h-3" />
                    {format(new Date(task.dueDate), 'MMM d, p')}
                  </div>
                )}
              </div>

              <button 
                onClick={() => deleteTask(task.id)}
                className="p-1.5 text-gray-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </motion.div>
          ))}

          {filteredTasks.length === 0 && !isAdding && (
            <div className="text-center py-12 opacity-20">
              <CheckCircle2 className="w-12 h-12 mx-auto mb-2" />
              <p className="text-xs font-bold uppercase tracking-widest">No tasks found</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
