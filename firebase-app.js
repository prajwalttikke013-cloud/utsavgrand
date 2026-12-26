import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 1. REPLACE THIS OBJECT WITH YOUR REAL firebaseConfig FROM FIREBASE CONSOLE
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAHjqO5BxhiI-P54qj_IMN42LVTI8J5hdA",
  authDomain: "utsavgrand-app.firebaseapp.com",
  projectId: "utsavgrand-app",
  storageBucket: "utsavgrand-app.firebasestorage.app",
  messagingSenderId: "945751219594",
  appId: "1:945751219594:web:17968bc951f582ebb83c73",
  measurementId: "G-862PM7V49M"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Default halls (used until you save updates to Firestore)
const DEFAULT_HALLS = {
  "royal-grand": {
    name: "Royal Grand Hall",
    description: "Pillarless main banquet hall ideal for weddings & receptions.",
    capacity: 800,
    morning: 35000,
    evening: 45000,
    fullDay: 70000,
  },
  "emerald-lawn": {
    name: "Emerald Lawn & Hall",
    description: "Indoor-outdoor space suited for engagements & sangeet nights.",
    capacity: 500,
    morning: 25000,
    evening: 32000,
    fullDay: 50000,
  },
  "pearl-conference": {
    name: "Pearl Conference Hall",
    description: "Modern space for corporate meets, naming ceremonies & birthdays.",
    capacity: 200,
    morning: 12000,
    evening: 15000,
    fullDay: 24000,
  },
};

let hallsData = structuredClone(DEFAULT_HALLS);

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatINR(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN");
}

function renderHalls() {
  const grid = document.getElementById("hallsGrid");
  if (!grid) return;

  grid.innerHTML = Object.entries(hallsData)
    .map(
      ([, hall]) => `
      <div class="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-lg font-bold font-serif text-stone-900">${escapeHtml(hall.name)}</h3>
          <span class="text-xs font-medium bg-brand-50 text-brand-700 px-2.5 py-1 rounded-full">
            Up to ${Number(hall.capacity || 0)} guests
          </span>
        </div>
        <p class="text-xs text-stone-500 mb-4">${escapeHtml(hall.description || "")}</p>
        <div class="space-y-2 text-sm border-t border-stone-100 pt-4">
          <div class="flex justify-between"><span class="text-stone-500">Morning</span><span class="font-semibold">${formatINR(hall.morning)}</span></div>
          <div class="flex justify-between"><span class="text-stone-500">Evening</span><span class="font-semibold">${formatINR(hall.evening)}</span></div>
          <div class="flex justify-between"><span class="text-stone-500">Full Day</span><span class="font-semibold text-brand-700">${formatINR(hall.fullDay)}</span></div>
        </div>
      </div>`
    )
    .join("");
}

function populateHallSelect() {
  const select = document.getElementById("hmHallSelect");
  if (!select) return;

  const currentVal = select.value;
  select.innerHTML = Object.entries(hallsData)
    .map(([id, hall]) => `<option value="${escapeHtml(id)}">${escapeHtml(hall.name)}</option>`)
    .join("");

  if (currentVal && hallsData[currentVal]) {
    select.value = currentVal;
  }
  window.loadHallIntoEditor();
}

// Listen to Firestore "halls" collection in real time
onSnapshot(
  collection(db, "halls"),
  (snapshot) => {
    const updated = structuredClone(DEFAULT_HALLS);
    snapshot.forEach((docSnap) => {
      updated[docSnap.id] = { ...(updated[docSnap.id] || {}), ...docSnap.data() };
    });
    hallsData = updated;
    renderHalls();
    populateHallSelect();
  },
  (error) => {
    console.error("Firestore read error:", error.message);
    renderHalls();
    populateHallSelect();
  }
);

// Track owner login state
onAuthStateChanged(auth, (user) => {
  const manageBtn = document.getElementById("manageHallsBtn");
  const loginBtn = document.getElementById("loginBtn");

  if (user) {
    manageBtn?.classList.remove("hidden");
    if (loginBtn) {
      loginBtn.textContent = "Logout";
      loginBtn.onclick = async () => {
        await signOut(auth);
      };
    }
  } else {
    manageBtn?.classList.add("hidden");
    if (loginBtn) {
      loginBtn.textContent = "Owner Login";
      loginBtn.onclick = () => window.openLoginModal();
    }
  }
});

// Load selected hall values into the tariff editor inputs
window.loadHallIntoEditor = function () {
  const id = document.getElementById("hmHallSelect")?.value;
  const hall = hallsData[id];
  if (!hall) return;

  document.getElementById("hmName").value = hall.name ?? "";
  document.getElementById("hmCapacity").value = hall.capacity ?? 0;
  document.getElementById("hmMorning").value = hall.morning ?? 0;
  document.getElementById("hmEvening").value = hall.evening ?? 0;
  document.getElementById("hmFullDay").value = hall.fullDay ?? 0;
};

// Refresh editor inputs whenever the Hall Manager modal opens
const baseOpenHallManager = window.openHallManagerModal;
window.openHallManagerModal = function () {
  populateHallSelect();
  baseOpenHallManager?.();
};

// Handle Owner Login form submit
window.handleAdminLogin = async function (event) {
  event.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
    document.getElementById("loginPassword").value = "";
    window.closeLoginModal();
  } catch (err) {
    alert("Login failed: " + err.message);
  }
};

// Handle Save to Cloud form submit
window.handleSaveHall = async function (event) {
  event.preventDefault();
  if (!auth.currentUser) {
    alert("Please log in as the owner first.");
    return;
  }

  const hallId = document.getElementById("hmHallSelect").value;
  const existing = hallsData[hallId] || {};

  const updatedHall = {
    name: document.getElementById("hmName").value.trim(),
    description: existing.description || "",
    capacity: Number(document.getElementById("hmCapacity").value),
    morning: Number(document.getElementById("hmMorning").value),
    evening: Number(document.getElementById("hmEvening").value),
    fullDay: Number(document.getElementById("hmFullDay").value),
  };

  try {
    await setDoc(doc(db, "halls", hallId), updatedHall, { merge: true });
    window.closeHallManagerModal();
    alert("Hall tariffs saved to cloud!");
  } catch (err) {
    alert("Could not save to Firestore: " + err.message);
  }
};