import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI, Type, Schema } from "@google/genai";

// --- Configuration ---
const API_KEY = process.env.API_KEY;
const MODEL_NAME = "gemini-2.5-flash";

// --- Types ---
type Role = "student" | "warden" | "admin";
type UserStatus = "pending" | "active" | "rejected";
type RequestStatus = "Pending" | "In Progress" | "Resolved";
type Priority = "Low" | "Medium" | "High" | "Critical";

interface User {
  id: string;
  name: string;
  email: string;
  password?: string; // In a real app, never store plain text
  role: Role;
  status: UserStatus;
  details?: {
    studentId?: string;
    department?: string;
    year?: string;
    phone?: string;
  };
  roomId?: string; // If student, assigned room
}

interface Room {
  number: string;
  capacity: number;
  type: "AC" | "Non-AC";
  occupants: string[]; // User IDs
  block?: string;
}

interface Complaint {
  id: string;
  studentId: string;
  studentName: string;
  description: string;
  category: string;
  priority: Priority;
  summary: string;
  roomNumber: string;
  status: RequestStatus;
  timestamp: Date;
}

interface Notice {
  id: string;
  title: string;
  content: string;
  date: string;
  author: string;
}

interface Payment {
  id: string;
  studentId: string;
  amount: number;
  status: "Paid" | "Pending" | "Overdue";
  description: string;
  date: string;
}

interface ChatMessage {
  role: "user" | "model";
  text: string;
}

// --- Initial Mock Data ---
const INITIAL_USERS: User[] = [
  { id: "admin1", name: "System Admin", email: "admin", password: "admin", role: "admin", status: "active" },
  { id: "warden1", name: "Chief Warden", email: "warden", password: "warden", role: "warden", status: "active" },
  { id: "student1", name: "John Doe", email: "student", password: "student", role: "student", status: "active", roomId: "101", details: { studentId: "S001", department: "CS", year: "3rd", phone: "123-456-7890" } },
  { id: "student2", name: "Alice Smith", email: "alice", password: "alice", role: "student", status: "active", roomId: "102", details: { studentId: "S002", department: "EE", year: "2nd", phone: "987-654-3210" } },
];

const INITIAL_ROOMS: Room[] = [
  { number: "101", capacity: 2, type: "AC", occupants: ["student1"], block: "Block A" },
  { number: "102", capacity: 2, type: "AC", occupants: ["student2"], block: "Block A" },
  { number: "103", capacity: 3, type: "Non-AC", occupants: [], block: "Block B" },
  { number: "104", capacity: 3, type: "Non-AC", occupants: [], block: "Block B" },
  { number: "201", capacity: 2, type: "AC", occupants: [], block: "Block A" },
];

const INITIAL_NOTICES: Notice[] = [
  { id: "n1", title: "Welcome New Students", content: "Please collect your ID cards from the office.", date: "2023-10-01", author: "Chief Warden" },
];

const INITIAL_COMPLAINTS: Complaint[] = [
  {
    id: "c1",
    studentId: "student1",
    studentName: "John Doe",
    description: "The tap in the bathroom is dripping constantly.",
    category: "Plumbing",
    priority: "Low",
    summary: "Leaky Tap",
    roomNumber: "101",
    status: "Pending",
    timestamp: new Date(Date.now() - 86400000),
  }
];

const INITIAL_PAYMENTS: Payment[] = [
  { id: "p1", studentId: "student1", amount: 12000, status: "Paid", description: "Hostel Fee - Sem 1", date: "2023-08-01" },
  { id: "p2", studentId: "student1", amount: 3500, status: "Pending", description: "Mess Fee - Oct", date: "2023-10-05" },
  { id: "p3", studentId: "student2", amount: 12000, status: "Paid", description: "Hostel Fee - Sem 1", date: "2023-08-02" },
];

// --- AI Service ---
const ai = new GoogleGenAI({ apiKey: API_KEY });

async function analyzeComplaint(description: string, room: string) {
  const responseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      category: { type: Type.STRING, description: "Category (Plumbing, Electrical, Furniture, Cleaning, Discipline, Leave Request, Room Change, Other)" },
      priority: { type: Type.STRING, description: "Priority (Low, Medium, High, Critical)" },
      summary: { type: Type.STRING, description: "Short 3-5 word summary" },
    },
    required: ["category", "priority", "summary"],
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze this hostel request/complaint for Room ${room}: "${description}". If it's a leave request or room change, categorize accordingly.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });
    return JSON.parse(response.text || "{}");
  } catch (e) {
    console.error("AI Error", e);
    return { category: "General", priority: "Medium", summary: "Request" };
  }
}

// --- Components ---

// 1. Authentication Component (Redesigned)
function AuthScreen({ onLogin }: { onLogin: (user: User) => void }) {
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [details, setDetails] = useState({ studentId: "", department: "", year: "", phone: "" });
  const [error, setError] = useState("");

  const handleLogin = () => {
    if (!selectedRole) return;
    onLogin({ email, password, name, details, isRegistering, role: selectedRole } as any);
  };

  const resetForm = () => {
      setEmail("");
      setPassword("");
      setName("");
      setDetails({ studentId: "", department: "", year: "", phone: "" });
      setError("");
      setIsRegistering(false);
  };

  if (!selectedRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6 relative overflow-hidden">
        {/* Background blobs for aesthetics */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl translate-x-1/2 translate-y-1/2"></div>

        <div className="relative z-10 w-full max-w-4xl">
           <div className="text-center mb-12">
             <h1 className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400 mb-4">HostelGenie</h1>
             <p className="text-slate-400 text-lg">Smart Hostel Management System</p>
           </div>
           
           <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
             {/* Student Card */}
             <button onClick={() => setSelectedRole("student")} className="group relative bg-slate-900 border border-slate-800 hover:border-indigo-500/50 p-8 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-indigo-500/20 hover:-translate-y-1 text-left">
               <div className="w-14 h-14 bg-indigo-500/20 rounded-xl flex items-center justify-center text-3xl mb-6 group-hover:scale-110 transition-transform">🎓</div>
               <h3 className="text-xl font-bold text-white mb-2">Student</h3>
               <p className="text-slate-400 text-sm leading-relaxed">Login to view your room details, pay fees, and submit requests.</p>
               <div className="absolute bottom-6 right-6 opacity-0 group-hover:opacity-100 transition-opacity text-indigo-400">➔</div>
             </button>

             {/* Warden Card */}
             <button onClick={() => setSelectedRole("warden")} className="group relative bg-slate-900 border border-slate-800 hover:border-purple-500/50 p-8 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-purple-500/20 hover:-translate-y-1 text-left">
               <div className="w-14 h-14 bg-purple-500/20 rounded-xl flex items-center justify-center text-3xl mb-6 group-hover:scale-110 transition-transform">🛡️</div>
               <h3 className="text-xl font-bold text-white mb-2">Warden</h3>
               <p className="text-slate-400 text-sm leading-relaxed">Manage room allocations, approve students, and resolve complaints.</p>
               <div className="absolute bottom-6 right-6 opacity-0 group-hover:opacity-100 transition-opacity text-purple-400">➔</div>
             </button>

             {/* Admin Card */}
             <button onClick={() => setSelectedRole("admin")} className="group relative bg-slate-900 border border-slate-800 hover:border-cyan-500/50 p-8 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/20 hover:-translate-y-1 text-left">
               <div className="w-14 h-14 bg-cyan-500/20 rounded-xl flex items-center justify-center text-3xl mb-6 group-hover:scale-110 transition-transform">⚙️</div>
               <h3 className="text-xl font-bold text-white mb-2">Admin</h3>
               <p className="text-slate-400 text-sm leading-relaxed">System-wide control, analytics, and staff management.</p>
               <div className="absolute bottom-6 right-6 opacity-0 group-hover:opacity-100 transition-opacity text-cyan-400">➔</div>
             </button>
           </div>
        </div>
      </div>
    );
  }

  // Individual Login Forms
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <div className="bg-slate-900 p-8 rounded-2xl shadow-2xl border border-slate-800 w-full max-w-md relative">
        <button onClick={() => { setSelectedRole(null); resetForm(); }} className="absolute top-4 left-4 text-slate-500 hover:text-white text-sm flex items-center gap-1">← Back</button>
        
        <div className="text-center mb-8 mt-4">
          <div className="w-16 h-16 mx-auto bg-gradient-to-br from-indigo-500/20 to-purple-500/20 rounded-full flex items-center justify-center text-4xl mb-4">
            {selectedRole === 'student' ? '🎓' : selectedRole === 'warden' ? '🛡️' : '⚙️'}
          </div>
          <h2 className="text-2xl font-bold text-white capitalize">{selectedRole} Login</h2>
          <p className="text-slate-500 text-sm mt-1">Please enter your credentials</p>
        </div>

        <div className="space-y-4">
           {/* Registration Fields for Student */}
           {isRegistering && selectedRole === 'student' && (
            <div className="space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Full Name" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
              <div className="grid grid-cols-2 gap-3">
                <input value={details.studentId} onChange={e => setDetails({...details, studentId: e.target.value})} placeholder="Student ID" className="bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
                <input value={details.year} onChange={e => setDetails({...details, year: e.target.value})} placeholder="Year" className="bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
              </div>
              <input value={details.department} onChange={e => setDetails({...details, department: e.target.value})} placeholder="Department" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
              <input value={details.phone} onChange={e => setDetails({...details, phone: e.target.value})} placeholder="Phone Number" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
            </div>
           )}

           <div className="space-y-3">
             <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email / Username" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
             <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:border-indigo-500 outline-none transition-colors" />
           </div>

           {error && <p className="text-red-400 text-sm text-center">{error}</p>}

           <button 
             onClick={handleLogin}
             className={`w-full py-3 rounded-lg font-bold text-white transition-all transform hover:scale-[1.02] ${
               selectedRole === 'student' ? 'bg-indigo-600 hover:bg-indigo-700' :
               selectedRole === 'warden' ? 'bg-purple-600 hover:bg-purple-700' :
               'bg-cyan-600 hover:bg-cyan-700'
             }`}
           >
             {isRegistering ? "Create Account" : "Login"}
           </button>
        </div>

        {selectedRole === 'student' && (
          <div className="mt-6 text-center text-sm">
            <span className="text-slate-500">{isRegistering ? "Already have an account?" : "New to HostelGenie?"} </span>
            <button onClick={() => setIsRegistering(!isRegistering)} className="text-indigo-400 hover:underline font-medium">
              {isRegistering ? "Login here" : "Register here"}
            </button>
          </div>
        )}
        
        {/* Mock Credentials Helper */}
        {!isRegistering && (
           <div className="mt-6 p-4 bg-slate-950/50 rounded-lg border border-slate-800 text-xs text-slate-500">
             <div className="font-bold mb-2 text-slate-400">Demo Credentials:</div>
             {selectedRole === 'student' && <div>Username: student, Password: student</div>}
             {selectedRole === 'warden' && <div>Username: warden, Password: warden</div>}
             {selectedRole === 'admin' && <div>Username: admin, Password: admin</div>}
           </div>
        )}
      </div>
    </div>
  );
}

// 2. Student Dashboard
function StudentDashboard({ user, rooms, complaints, onAddComplaint, notices, payments }: any) {
  const [desc, setDesc] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [tab, setTab] = useState("dashboard"); // dashboard, complaints

  const assignedRoom = rooms.find((r: Room) => r.number === user.roomId);
  const myComplaints = complaints.filter((c: Complaint) => c.studentId === user.id);
  const myPayments = payments.filter((p: Payment) => p.studentId === user.id);

  const handleComplaintSubmit = async () => {
    if (!desc) return;
    setIsProcessing(true);
    const roomNum = user.roomId || "Unassigned";
    const analysis = await analyzeComplaint(desc, roomNum);
    onAddComplaint({
      description: desc,
      category: analysis.category,
      priority: analysis.priority,
      summary: analysis.summary,
      roomNumber: roomNum,
    });
    setDesc("");
    setIsProcessing(false);
  };

  if (user.status === "pending") {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-8">
        <div className="w-20 h-20 bg-yellow-500/20 rounded-full flex items-center justify-center text-4xl mb-4">⏳</div>
        <h2 className="text-2xl font-bold text-white mb-2">Approval Pending</h2>
        <p className="text-slate-400 max-w-md">Your registration has been submitted. Please wait for the Warden to approve your account. You will receive a notification once active.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex space-x-2 bg-slate-800 p-1 rounded-lg w-fit">
        {["dashboard", "services"].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium capitalize transition-all ${tab === t ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
          >
            {t === "services" ? "Requests & Issues" : t}
          </button>
        ))}
      </div>

      {tab === "dashboard" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: Profile & Room */}
          <div className="space-y-6">
            {/* Profile Card */}
            <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
               <h3 className="text-slate-400 text-xs font-bold uppercase mb-4">Student Profile</h3>
               <div className="flex items-center gap-4 mb-6">
                 <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-2xl font-bold text-white">
                   {user.name.charAt(0)}
                 </div>
                 <div>
                   <div className="text-white font-bold text-lg">{user.name}</div>
                   <div className="text-slate-400 text-sm">{user.email}</div>
                 </div>
               </div>
               <div className="space-y-3">
                 <div className="flex justify-between border-b border-slate-700 pb-2">
                   <span className="text-slate-500 text-sm">Student ID</span>
                   <span className="text-slate-200 text-sm">{user.details?.studentId || "N/A"}</span>
                 </div>
                 <div className="flex justify-between border-b border-slate-700 pb-2">
                   <span className="text-slate-500 text-sm">Department</span>
                   <span className="text-slate-200 text-sm">{user.details?.department || "N/A"}</span>
                 </div>
                 <div className="flex justify-between border-b border-slate-700 pb-2">
                   <span className="text-slate-500 text-sm">Year</span>
                   <span className="text-slate-200 text-sm">{user.details?.year || "N/A"}</span>
                 </div>
                 <div className="flex justify-between border-b border-slate-700 pb-2">
                   <span className="text-slate-500 text-sm">Phone</span>
                   <span className="text-slate-200 text-sm">{user.details?.phone || "N/A"}</span>
                 </div>
               </div>
            </div>

            {/* Room Card */}
            <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
              <h3 className="text-slate-400 text-xs font-bold uppercase mb-4">Room Allocation</h3>
              {assignedRoom ? (
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div>
                       <div className="text-4xl font-bold text-white mb-1">{assignedRoom.number}</div>
                       <div className="text-indigo-400 text-sm">{assignedRoom.type}</div>
                    </div>
                    <div className="bg-slate-700 px-3 py-1 rounded text-xs text-slate-300">
                      {assignedRoom.block || "Block A"}
                    </div>
                  </div>
                  <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden mb-2">
                     <div className="bg-green-500 h-full" style={{ width: `${(assignedRoom.occupants.length / assignedRoom.capacity) * 100}%` }}></div>
                  </div>
                  <div className="text-slate-500 text-xs flex justify-between">
                    <span>Occupancy</span>
                    <span>{assignedRoom.occupants.length} / {assignedRoom.capacity} Students</span>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6">
                   <div className="text-slate-600 text-4xl mb-2">🛏️</div>
                   <div className="text-slate-400 text-sm">No room assigned yet.</div>
                   <div className="text-slate-500 text-xs">Contact warden for allocation.</div>
                </div>
              )}
            </div>
          </div>

          {/* Column 2 & 3: Financials & Notices */}
          <div className="lg:col-span-2 space-y-6">
            {/* Payment History */}
            <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
              <h3 className="text-slate-400 text-xs font-bold uppercase mb-4">Payment History</h3>
              {myPayments.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-900/50 text-slate-500 text-xs uppercase">
                      <tr>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700">
                      {myPayments.map(p => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 text-white text-sm">{p.description}</td>
                          <td className="px-4 py-3 text-slate-400 text-sm">{p.date}</td>
                          <td className="px-4 py-3 text-slate-200 text-sm font-mono">${p.amount}</td>
                          <td className="px-4 py-3">
                            <span className={`text-[10px] uppercase font-bold px-2 py-1 rounded ${
                              p.status === "Paid" ? "bg-green-500/20 text-green-400" :
                              p.status === "Pending" ? "bg-yellow-500/20 text-yellow-400" :
                              "bg-red-500/20 text-red-400"
                            }`}>
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-slate-500 text-sm text-center py-4">No payment records found.</div>
              )}
            </div>

            {/* Notices */}
            <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
              <h3 className="text-slate-400 text-xs font-bold uppercase mb-4">Notice Board</h3>
              <div className="space-y-4">
                {notices.map((n: Notice) => (
                  <div key={n.id} className="bg-slate-900/50 p-4 rounded border-l-4 border-indigo-500 hover:bg-slate-900 transition-colors">
                    <div className="flex justify-between items-start">
                      <h4 className="font-bold text-slate-200 text-sm">{n.title}</h4>
                      <span className="text-[10px] text-slate-500">{n.date}</span>
                    </div>
                    <p className="text-slate-400 text-sm mt-2">{n.content}</p>
                    <div className="mt-2 text-[10px] text-indigo-400 font-medium">By {n.author}</div>
                  </div>
                ))}
                {notices.length === 0 && <div className="text-slate-500 text-sm">No recent notices.</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "services" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
            <h3 className="text-white font-bold mb-4 flex items-center gap-2">
              <span>📝</span> Submit Request
            </h3>
            <div className="flex gap-2 mb-3">
               <button onClick={() => setDesc("I would like to apply for leave from [Start Date] to [End Date] because...")} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded-full transition-colors">Leave Application</button>
               <button onClick={() => setDesc("I request a room change because...")} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded-full transition-colors">Room Change</button>
               <button onClick={() => setDesc("The ceiling light is flickering...")} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded-full transition-colors">Maintenance</button>
            </div>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Describe your issue or request..."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white h-32 focus:border-indigo-500 outline-none resize-none"
            />
            <button
              onClick={handleComplaintSubmit}
              disabled={isProcessing || !user.roomId}
              className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-2 rounded-lg font-medium transition-all flex items-center justify-center gap-2"
            >
              {isProcessing ? "AI Analyzing..." : "Submit Request"}
            </button>
            {!user.roomId && <p className="text-red-400 text-xs mt-2 text-center">You must have an assigned room to submit requests.</p>}
          </div>

          <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col">
            <h3 className="text-white font-bold mb-4">Request History</h3>
            <div className="flex-1 overflow-y-auto space-y-3 pr-2 max-h-96">
              {myComplaints.map((c: Complaint) => (
                <div key={c.id} className="p-4 bg-slate-900 rounded border border-slate-700">
                  <div className="flex justify-between items-start mb-2">
                    <span className={`text-[10px] font-bold px-2 py-1 rounded uppercase ${
                      c.category.includes('Leave') || c.category.includes('Room') ? 'bg-purple-500/20 text-purple-400' :
                      c.priority === 'High' || c.priority === 'Critical' ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'
                    }`}>{c.category}</span>
                    <span className={`text-[10px] font-medium ${
                      c.status === "Resolved" ? "text-green-500" : "text-yellow-500"
                    }`}>{c.status}</span>
                  </div>
                  <div className="font-medium text-slate-200 text-sm">{c.summary}</div>
                  <div className="text-xs text-slate-400 mt-1">{c.description}</div>
                  <div className="text-[10px] text-slate-600 mt-2 text-right">{c.timestamp.toLocaleDateString()}</div>
                </div>
              ))}
              {myComplaints.length === 0 && <div className="text-slate-500 text-sm text-center mt-10">No requests filed.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 3. Warden Dashboard
function WardenDashboard({ users, rooms, setUsers, setRooms, complaints, setComplaints, notices, setNotices }: any) {
  const [activeTab, setActiveTab] = useState("approvals");
  const pendingStudents = users.filter((u: User) => u.role === "student" && u.status === "pending");

  // Approval Logic
  const handleApprove = (id: string, approved: boolean) => {
    setUsers(users.map((u: User) => u.id === id ? { ...u, status: approved ? "active" : "rejected" } : u));
  };

  // Allocation Logic
  const handleAllocate = (userId: string, roomNum: string) => {
    // Remove from old room if any
    const updatedRooms = rooms.map((r: Room) => ({
      ...r,
      occupants: r.occupants.filter(oid => oid !== userId)
    }));
    // Add to new room
    const targetRoomIndex = updatedRooms.findIndex((r: Room) => r.number === roomNum);
    if (targetRoomIndex >= 0 && updatedRooms[targetRoomIndex].occupants.length < updatedRooms[targetRoomIndex].capacity) {
      updatedRooms[targetRoomIndex].occupants.push(userId);
      setRooms(updatedRooms);
      setUsers(users.map((u: User) => u.id === userId ? { ...u, roomId: roomNum } : u));
    }
  };

  // Chat Assistant
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  
  const sendChatMessage = async () => {
    if(!chatInput) return;
    const msg = chatInput;
    setChatHistory(prev => [...prev, {role: "user", text: msg}]);
    setChatInput("");
    setChatLoading(true);
    try {
      const chat = ai.chats.create({
        model: MODEL_NAME,
        history: chatHistory.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
        config: { systemInstruction: "You are a hostel warden assistant. Help with notices, conflict resolution, and management." }
      });
      const res = await chat.sendMessage({ message: msg });
      setChatHistory(prev => [...prev, {role: "model", text: res.text}]);
    } catch(e) {
      setChatHistory(prev => [...prev, {role: "model", text: "Error connecting to AI."}]);
    }
    setChatLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex space-x-2 bg-slate-800 p-1 rounded-lg w-fit">
        {["approvals", "rooms", "complaints", "assistant"].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-md text-sm font-medium capitalize transition-all ${activeTab === tab ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
          >
            {tab} {tab === "approvals" && pendingStudents.length > 0 && <span className="ml-1 bg-red-500 text-white text-[10px] px-1.5 rounded-full">{pendingStudents.length}</span>}
          </button>
        ))}
      </div>

      {activeTab === "approvals" && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <div className="p-4 border-b border-slate-700 font-bold text-white">Pending Registrations</div>
          {pendingStudents.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No pending requests.</div>
          ) : (
            <div className="divide-y divide-slate-700">
              {pendingStudents.map((u: User) => (
                <div key={u.id} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-white font-medium">{u.name}</div>
                    <div className="text-slate-400 text-sm">{u.details?.studentId} • {u.details?.department}</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleApprove(u.id, true)} className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-sm rounded">Approve</button>
                    <button onClick={() => handleApprove(u.id, false)} className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-sm rounded">Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "rooms" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
            <h3 className="text-white font-bold mb-4">Room Allocation</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
               {users.filter((u: User) => u.role === "student" && u.status === "active").map((u: User) => (
                 <div key={u.id} className="flex items-center justify-between bg-slate-900 p-2 rounded">
                   <span className="text-slate-300 text-sm">{u.name} ({u.roomId || "Unassigned"})</span>
                   <select 
                     className="bg-slate-800 text-white text-xs p-1 rounded border border-slate-700"
                     value={u.roomId || ""}
                     onChange={(e) => handleAllocate(u.id, e.target.value)}
                   >
                     <option value="">Select Room</option>
                     {rooms.map((r: Room) => (
                       <option key={r.number} value={r.number} disabled={r.occupants.length >= r.capacity && !r.occupants.includes(u.id)}>
                         {r.number} ({r.occupants.length}/{r.capacity})
                       </option>
                     ))}
                   </select>
                 </div>
               ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 content-start">
            {rooms.map((r: Room) => (
              <div key={r.number} className="bg-slate-800 p-3 rounded-lg border border-slate-700 relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                   <span className="font-bold text-white text-lg">{r.number}</span>
                   <span className="text-[10px] uppercase text-slate-500 bg-slate-900 px-1 rounded">{r.type}</span>
                </div>
                <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
                   <div className="bg-indigo-500 h-full transition-all" style={{width: `${(r.occupants.length / r.capacity) * 100}%`}} />
                </div>
                <div className="text-xs text-slate-400 mt-1 text-right">{r.occupants.length} / {r.capacity} Beds</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "complaints" && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-900 text-slate-400 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Room</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {complaints.map((c: Complaint) => (
                <tr key={c.id} className="hover:bg-slate-700/50">
                  <td className="px-4 py-3">
                    <div className="text-white text-sm font-medium">{c.summary}</div>
                    <div className="text-slate-500 text-xs">{c.category} • {c.studentName}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300 text-sm">{c.roomNumber}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-1 rounded font-bold ${c.priority === 'High' ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>{c.priority}</span>
                  </td>
                  <td className="px-4 py-3">
                    <button 
                      onClick={() => setComplaints(complaints.map((cx: Complaint) => cx.id === c.id ? {...cx, status: "Resolved"} : cx))}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-2 py-1 rounded"
                    >
                      Resolve
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "assistant" && (
        <div className="flex flex-col h-[500px] bg-slate-800 rounded-xl border border-slate-700">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
             {chatHistory.map((m, i) => (
               <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                 <div className={`max-w-[80%] p-3 rounded-lg text-sm ${m.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-200'}`}>{m.text}</div>
               </div>
             ))}
             {chatLoading && <div className="text-slate-500 text-xs ml-4">Assistant is typing...</div>}
          </div>
          <div className="p-4 bg-slate-900 border-t border-slate-700 flex gap-2">
            <input 
              value={chatInput} 
              onChange={e => setChatInput(e.target.value)} 
              onKeyDown={e => e.key === 'Enter' && sendChatMessage()}
              className="flex-1 bg-slate-800 border border-slate-700 rounded p-2 text-white text-sm" 
              placeholder="Draft a notice about quiet hours..." 
            />
            <button onClick={sendChatMessage} className="bg-indigo-600 text-white px-4 py-2 rounded text-sm">Send</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 4. Admin Dashboard
function AdminDashboard({ users, setUsers, rooms, setRooms, payments, setPayments }: any) {
  const [activeTab, setActiveTab] = useState("wardens");
  const [newWardenEmail, setNewWardenEmail] = useState("");
  const [newWardenName, setNewWardenName] = useState("");

  // Room Management State
  const [roomForm, setRoomForm] = useState({ number: "", capacity: 2, type: "AC", block: "" });
  const [isEditingRoom, setIsEditingRoom] = useState(false);

  // Payment Management State
  const [paymentFilterStatus, setPaymentFilterStatus] = useState("All");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [newPayment, setNewPayment] = useState({ studentId: "", amount: "", description: "", status: "Pending", date: new Date().toISOString().split('T')[0] });

  const addWarden = () => {
    if(!newWardenEmail || !newWardenName) return;
    const newWarden: User = {
      id: `warden${Date.now()}`,
      name: newWardenName,
      email: newWardenEmail,
      password: "password", // Default
      role: "warden",
      status: "active"
    };
    setUsers([...users, newWarden]);
    setNewWardenName("");
    setNewWardenEmail("");
  };

  const handleAddRoom = () => {
    if (!roomForm.number || !roomForm.block) {
        alert("Please fill in Room Number and Block");
        return;
    }
    if (rooms.some((r: Room) => r.number === roomForm.number)) {
        alert("Room number already exists!");
        return;
    }
    const newRoom: Room = {
        number: roomForm.number,
        capacity: Number(roomForm.capacity),
        type: roomForm.type as "AC" | "Non-AC",
        block: roomForm.block,
        occupants: []
    };
    setRooms([...rooms, newRoom]);
    resetRoomForm();
  };

  const handleEditRoom = (room: Room) => {
    setRoomForm({ 
        number: room.number, 
        capacity: room.capacity, 
        type: room.type, 
        block: room.block || "" 
    });
    setIsEditingRoom(true);
  };

  const handleUpdateRoom = () => {
    setRooms(rooms.map((r: Room) => r.number === roomForm.number ? {
        ...r,
        capacity: Number(roomForm.capacity),
        type: roomForm.type as "AC" | "Non-AC",
        block: roomForm.block
    } : r));
    resetRoomForm();
  };

  const handleDeleteRoom = (roomNum: string) => {
    if (window.confirm(`Delete Room ${roomNum}?`)) {
        setRooms(rooms.filter((r: Room) => r.number !== roomNum));
        setUsers(users.map((u: User) => u.roomId === roomNum ? { ...u, roomId: undefined } : u));
    }
  };

  const resetRoomForm = () => {
     setRoomForm({ number: "", capacity: 2, type: "AC", block: "" });
     setIsEditingRoom(false);
  };

  // Payment Logic
  const handleAddPayment = () => {
    if (!newPayment.studentId || !newPayment.amount || !newPayment.description) return;
    const payment: Payment = {
        id: `p${Date.now()}`,
        studentId: newPayment.studentId,
        amount: Number(newPayment.amount),
        description: newPayment.description,
        status: newPayment.status as "Paid" | "Pending" | "Overdue",
        date: newPayment.date
    };
    setPayments([payment, ...payments]);
    setNewPayment({ ...newPayment, amount: "", description: "" }); // Keep student selected
  };

  const togglePaymentStatus = (id: string) => {
      setPayments(payments.map((p: Payment) => 
          p.id === id ? { ...p, status: p.status === 'Paid' ? 'Pending' : 'Paid' } : p
      ));
  };

  const studentUsers = users.filter((u: User) => u.role === "student");
  const filteredPayments = payments.filter((p: Payment) => {
    const matchesStatus = paymentFilterStatus === "All" || p.status === paymentFilterStatus;
    const student = users.find((u: User) => u.id === p.studentId);
    const matchesSearch = (student?.name.toLowerCase() || "").includes(paymentSearch.toLowerCase()) || 
                          p.description.toLowerCase().includes(paymentSearch.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-6">
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div className="text-slate-400 text-xs font-bold uppercase">Total Users</div>
          <div className="text-3xl font-bold text-white mt-1">{users.length}</div>
        </div>
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div className="text-slate-400 text-xs font-bold uppercase">Total Rooms</div>
          <div className="text-3xl font-bold text-white mt-1">{rooms.length}</div>
        </div>
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
           <div className="text-slate-400 text-xs font-bold uppercase">Students</div>
           <div className="text-3xl font-bold text-white mt-1">{users.filter((u: User) => u.role === "student").length}</div>
        </div>
      </div>

      <div className="flex space-x-2 bg-slate-800 p-1 rounded-lg w-fit">
        {["wardens", "rooms", "payments"].map(tab => (
        <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-md text-sm font-medium capitalize transition-all ${activeTab === tab ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
        >
            {tab === 'wardens' ? 'Manage Wardens' : tab === 'rooms' ? 'Manage Rooms' : 'Manage Payments'}
        </button>
        ))}
      </div>

      {activeTab === 'wardens' && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6">
          <h3 className="text-white font-bold mb-4">Manage Wardens</h3>
          <div className="flex gap-4 mb-6">
            <input value={newWardenName} onChange={e => setNewWardenName(e.target.value)} placeholder="Warden Name" className="flex-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white" />
            <input value={newWardenEmail} onChange={e => setNewWardenEmail(e.target.value)} placeholder="Email" className="flex-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white" />
            <button onClick={addWarden} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded font-medium">Add Warden</button>
          </div>
          <div className="space-y-2">
            {users.filter((u: User) => u.role === "warden").map((u: User) => (
              <div key={u.id} className="flex justify-between items-center bg-slate-900 p-3 rounded border border-slate-800">
                <div>
                  <div className="text-white font-medium">{u.name}</div>
                  <div className="text-slate-500 text-xs">{u.email}</div>
                </div>
                <button onClick={() => setUsers(users.filter((x: User) => x.id !== u.id))} className="text-red-500 hover:text-red-400 text-sm">Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'rooms' && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6">
            <h3 className="text-white font-bold mb-4">{isEditingRoom ? "Edit Room" : "Add New Room"}</h3>
            <div className="flex gap-4 mb-6 items-end flex-wrap">
                 <div className="flex-1 min-w-[120px]">
                    <label className="text-xs text-slate-400 mb-1 block">Room No</label>
                    <input 
                        value={roomForm.number} 
                        onChange={e => setRoomForm({...roomForm, number: e.target.value})} 
                        placeholder="e.g. 101" 
                        disabled={isEditingRoom}
                        className={`w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white ${isEditingRoom ? 'opacity-50 cursor-not-allowed' : ''}`} 
                    />
                 </div>
                 <div className="flex-1 min-w-[120px]">
                    <label className="text-xs text-slate-400 mb-1 block">Block</label>
                    <input value={roomForm.block} onChange={e => setRoomForm({...roomForm, block: e.target.value})} placeholder="e.g. Block A" className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white" />
                 </div>
                 <div className="flex-1 min-w-[100px]">
                    <label className="text-xs text-slate-400 mb-1 block">Capacity</label>
                    <input type="number" value={roomForm.capacity} onChange={e => setRoomForm({...roomForm, capacity: Number(e.target.value)})} className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white" />
                 </div>
                 <div className="flex-1 min-w-[120px]">
                    <label className="text-xs text-slate-400 mb-1 block">Type</label>
                    <select value={roomForm.type} onChange={e => setRoomForm({...roomForm, type: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white">
                        <option value="AC">AC</option>
                        <option value="Non-AC">Non-AC</option>
                    </select>
                 </div>
                 <div className="flex gap-2">
                    <button onClick={isEditingRoom ? handleUpdateRoom : handleAddRoom} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded font-medium h-[42px]">
                        {isEditingRoom ? "Update" : "Add"}
                    </button>
                    {isEditingRoom && (
                        <button onClick={resetRoomForm} className="bg-slate-600 hover:bg-slate-700 text-white px-4 py-2 rounded font-medium h-[42px]">Cancel</button>
                    )}
                 </div>
            </div>

            <div className="space-y-2 max-h-[400px] overflow-y-auto">
               <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-900 text-slate-400 text-xs uppercase sticky top-0">
                        <tr>
                            <th className="px-4 py-3 rounded-tl">Room</th>
                            <th className="px-4 py-3">Block</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Capacity</th>
                            <th className="px-4 py-3">Occupancy</th>
                            <th className="px-4 py-3 rounded-tr text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                        {rooms.map((r: Room) => (
                            <tr key={r.number} className="hover:bg-slate-700/30">
                                <td className="px-4 py-3 font-bold text-white">{r.number}</td>
                                <td className="px-4 py-3 text-slate-300">{r.block}</td>
                                <td className="px-4 py-3 text-slate-300">
                                    <span className={`text-[10px] px-2 py-0.5 rounded ${r.type === 'AC' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-600/30 text-slate-400'}`}>{r.type}</span>
                                </td>
                                <td className="px-4 py-3 text-slate-300">{r.capacity}</td>
                                <td className="px-4 py-3 text-slate-300">
                                    <div className="flex items-center gap-2">
                                        <div className="w-16 bg-slate-700 h-1.5 rounded-full overflow-hidden">
                                            <div className="bg-green-500 h-full" style={{ width: `${(r.occupants.length / r.capacity) * 100}%` }}></div>
                                        </div>
                                        <span className="text-xs">{r.occupants.length}</span>
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-right space-x-2">
                                    <button onClick={() => handleEditRoom(r)} className="text-indigo-400 hover:text-indigo-300 text-sm">Edit</button>
                                    <button onClick={() => handleDeleteRoom(r.number)} className="text-red-400 hover:text-red-300 text-sm">Delete</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
               </table>
               {rooms.length === 0 && <div className="text-slate-500 text-center py-4">No rooms found.</div>}
            </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6">
            <h3 className="text-white font-bold mb-4">Manage Payments</h3>
            
            {/* Add Payment Form */}
            <div className="bg-slate-900/50 p-4 rounded-lg mb-6 border border-slate-800">
                <h4 className="text-slate-400 text-xs font-bold uppercase mb-3">Record New Payment</h4>
                <div className="flex gap-4 items-end flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                        <label className="text-xs text-slate-500 mb-1 block">Student</label>
                        <select 
                            value={newPayment.studentId} 
                            onChange={e => setNewPayment({...newPayment, studentId: e.target.value})}
                            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white text-sm"
                        >
                            <option value="">Select Student</option>
                            {studentUsers.map((u: User) => (
                                <option key={u.id} value={u.id}>{u.name} ({u.details?.studentId})</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex-1 min-w-[120px]">
                        <label className="text-xs text-slate-500 mb-1 block">Amount</label>
                        <input type="number" value={newPayment.amount} onChange={e => setNewPayment({...newPayment, amount: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white text-sm" placeholder="0.00" />
                    </div>
                    <div className="flex-1 min-w-[200px]">
                        <label className="text-xs text-slate-500 mb-1 block">Description</label>
                        <input value={newPayment.description} onChange={e => setNewPayment({...newPayment, description: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white text-sm" placeholder="e.g. Hostel Fee 2024" />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                         <label className="text-xs text-slate-500 mb-1 block">Date</label>
                         <input type="date" value={newPayment.date} onChange={e => setNewPayment({...newPayment, date: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white text-sm" />
                    </div>
                    <button onClick={handleAddPayment} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded font-medium text-sm h-[38px]">
                        Add Record
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex gap-4 mb-4">
                 <input 
                    placeholder="Search by student name or description..." 
                    value={paymentSearch}
                    onChange={e => setPaymentSearch(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white text-sm"
                 />
                 <select 
                    value={paymentFilterStatus} 
                    onChange={e => setPaymentFilterStatus(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white text-sm min-w-[150px]"
                 >
                    <option value="All">All Status</option>
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                    <option value="Overdue">Overdue</option>
                 </select>
            </div>

            {/* List */}
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
               <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-900 text-slate-400 text-xs uppercase sticky top-0">
                        <tr>
                            <th className="px-4 py-3 rounded-tl">Student</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Amount</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 rounded-tr text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                        {filteredPayments.map((p: Payment) => {
                             const student = users.find((u: User) => u.id === p.studentId);
                             return (
                                <tr key={p.id} className="hover:bg-slate-700/30">
                                    <td className="px-4 py-3">
                                        <div className="text-white font-medium text-sm">{student?.name || "Unknown"}</div>
                                        <div className="text-slate-500 text-xs">{student?.details?.studentId}</div>
                                    </td>
                                    <td className="px-4 py-3 text-slate-300 text-sm">{p.description}</td>
                                    <td className="px-4 py-3 text-slate-400 text-xs">{p.date}</td>
                                    <td className="px-4 py-3 text-slate-200 font-mono text-sm">${p.amount}</td>
                                    <td className="px-4 py-3">
                                        <span className={`text-[10px] uppercase font-bold px-2 py-1 rounded ${
                                          p.status === "Paid" ? "bg-green-500/20 text-green-400" :
                                          p.status === "Pending" ? "bg-yellow-500/20 text-yellow-400" :
                                          "bg-red-500/20 text-red-400"
                                        }`}>
                                          {p.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                         {p.status !== 'Paid' && (
                                            <button onClick={() => togglePaymentStatus(p.id)} className="text-xs bg-green-600/20 hover:bg-green-600/40 text-green-400 px-2 py-1 rounded transition-colors">
                                                Mark Paid
                                            </button>
                                         )}
                                    </td>
                                </tr>
                             );
                        })}
                    </tbody>
               </table>
               {filteredPayments.length === 0 && <div className="text-slate-500 text-center py-4">No payment records found.</div>}
            </div>
        </div>
      )}
    </div>
  );
}

// 5. Main App Controller
function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  
  // Database State
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [rooms, setRooms] = useState<Room[]>(INITIAL_ROOMS);
  const [complaints, setComplaints] = useState<Complaint[]>(INITIAL_COMPLAINTS);
  const [notices, setNotices] = useState<Notice[]>(INITIAL_NOTICES);
  const [payments, setPayments] = useState<Payment[]>(INITIAL_PAYMENTS);

  const handleLogin = (creds: any) => {
    if (creds.isRegistering) {
      // Registration Logic
      const newUser: User = {
        id: `student${Date.now()}`,
        name: creds.name,
        email: creds.email,
        password: creds.password,
        role: "student",
        status: "pending", // Important: Waiting for Warden
        details: creds.details,
      };
      setUsers([...users, newUser]);
      setCurrentUser(newUser);
    } else {
      // Login Logic (Simple mock check)
      const user = users.find(u => u.email === creds.email && u.password === creds.password);
      if (user) {
        if (user.role === creds.role) {
            setCurrentUser(user);
        } else {
            alert(`Access Denied: This account is not a ${creds.role} account.`);
        }
      } else {
        alert("Invalid credentials! (Try demo accounts: admin/admin, warden/warden, student/student)");
      }
    }
  };

  const handleLogout = () => setCurrentUser(null);

  const handleAddComplaint = (data: any) => {
    if (!currentUser) return;
    const newComplaint: Complaint = {
      id: `c${Date.now()}`,
      studentId: currentUser.id,
      studentName: currentUser.name,
      description: data.description,
      category: data.category || "General",
      priority: data.priority || "Medium",
      summary: data.summary || "Complaint",
      roomNumber: data.roomNumber,
      status: "Pending",
      timestamp: new Date()
    };
    setComplaints([newComplaint, ...complaints]);
  };

  if (!currentUser) {
    return <AuthScreen onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col md:flex-row">
      {/* Sidebar */}
      <div className="w-full md:w-64 bg-slate-900 border-r border-slate-800 p-4 flex flex-col">
        <div className="mb-8 p-2">
          <h1 className="text-2xl font-bold text-white">HostelGenie</h1>
          <p className="text-xs text-slate-500 uppercase tracking-widest mt-1">{currentUser.role} Portal</p>
        </div>
        
        <div className="flex-1 space-y-2">
           <div className="bg-slate-800/50 p-3 rounded-lg flex items-center gap-3 mb-4">
             <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-lg">
               {currentUser.name.charAt(0)}
             </div>
             <div className="overflow-hidden">
               <div className="text-white font-medium truncate">{currentUser.name}</div>
               <div className="text-slate-500 text-xs truncate">{currentUser.email}</div>
             </div>
           </div>
        </div>

        <button onClick={handleLogout} className="mt-auto w-full bg-slate-800 hover:bg-red-900/20 hover:text-red-400 text-slate-400 py-2 rounded-lg transition-colors flex items-center justify-center gap-2">
          <span>Logout</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-8 overflow-y-auto">
        <header className="mb-8 flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-white">Dashboard</h2>
            <p className="text-slate-400 text-sm">Overview & Management</p>
          </div>
          {currentUser.role === 'warden' && (
            <button 
              onClick={() => {
                const title = prompt("Notice Title");
                const content = prompt("Content");
                if(title && content) setNotices([{id: `n${Date.now()}`, title, content, date: new Date().toLocaleDateString(), author: currentUser.name}, ...notices]);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded shadow-lg text-sm"
            >
              + Post Notice
            </button>
          )}
        </header>

        {currentUser.role === 'student' && (
          <StudentDashboard 
            user={currentUser} 
            rooms={rooms} 
            complaints={complaints} 
            onAddComplaint={handleAddComplaint} 
            notices={notices}
            payments={payments}
          />
        )}
        
        {currentUser.role === 'warden' && (
          <WardenDashboard 
            users={users} 
            rooms={rooms} 
            complaints={complaints}
            setUsers={setUsers}
            setRooms={setRooms}
            setComplaints={setComplaints}
            notices={notices}
            setNotices={setNotices}
          />
        )}

        {currentUser.role === 'admin' && (
          <AdminDashboard users={users} setUsers={setUsers} rooms={rooms} setRooms={setRooms} payments={payments} setPayments={setPayments} />
        )}
      </div>
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);