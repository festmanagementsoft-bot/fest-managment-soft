import { initializeApp } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, setLogLevel, collection, getDocs, doc, getDocFromServer, writeBatch, setDoc, getDoc, getCountFromServer, serverTimestamp, query, where, addDoc } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-storage.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-functions.js";
import { chunkOperations, slugifyFestName, escapeHTML, safeJsonParse, formatErrorMessage } from "./core-utils.js";
import { uiIcon } from "./icon-registry.js";
import {
    OperationType,
    createLogger,
    handleFirestoreError as rawHandleFirestoreError,
    withRetry,
    sanitizeStudentPayload,
    sanitizeFinancePayload,
    sanitizeAnnouncementPayload,
    validateTenantId,
    runConnectionCheck
} from "./runtime-guard.js";

const firebaseConfig = {
    apiKey: "AIzaSyCfPrAoOFewugA5DcZz3i7UpXWhqT84-7Y",
    authDomain: "fest-management-soft.firebaseapp.com",
    projectId: "fest-management-soft",
    storageBucket: "fest-management-soft.firebasestorage.app",
    messagingSenderId: "580548120982",
    appId: "1:580548120982:web:a2bb6e7da23fcbf19bcdb7",
    measurementId: ""
};
export const FIREBASE_DATABASE_ID = "ai-studio-festmangementsou-47cfec16-a3d7-4e70-9c4f-75491f2bf1b5";
export const BOOTSTRAP_SUPER_ADMIN_EMAILS = [
    "festmanagementsoft@gmail.com",
    "hidayathussibiyanmadarasayenmo@gmail.com"
];

export const app = initializeApp(firebaseConfig);
setLogLevel('error');
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("email");
googleProvider.addScope("profile");
googleProvider.setCustomParameters({ prompt: "select_account" });
export const storage = getStorage(app);
export const functions = getFunctions(app);
export { httpsCallable };
export { collection, getDocs, doc, writeBatch, setDoc, getDoc, getCountFromServer, serverTimestamp, query, where, addDoc };

let dbInstance;
try {
    dbInstance = initializeFirestore(app, {
        localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager()
        }),
        experimentalForceLongPolling: true
    }, FIREBASE_DATABASE_ID);
} catch (e) {
    try {
        dbInstance = initializeFirestore(app, {
            localCache: persistentLocalCache(),
            experimentalForceLongPolling: true
        }, FIREBASE_DATABASE_ID);
    } catch (e2) {
        dbInstance = initializeFirestore(app, {
            localCache: memoryLocalCache(),
            experimentalForceLongPolling: true
        }, FIREBASE_DATABASE_ID);
    }
}
export const db = dbInstance;

export { OperationType, createLogger, withRetry, sanitizeStudentPayload, sanitizeFinancePayload, sanitizeAnnouncementPayload, validateTenantId };

const log = createLogger('firebase');

export function handleFirestoreError(error, operationType = OperationType.GET, path = null) {
    return rawHandleFirestoreError(error, operationType, path, auth?.currentUser || null);
}

async function testConnection() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    await runConnectionCheck(db, getDocFromServer, doc);
}
if (typeof window !== "undefined") {
    setTimeout(() => { void testConnection(); }, 1000);
}

export function normalizeCategoryName(name) {
    if (!name) return "";
    const cleaned = name.replace(/-/g, ' ').trim().replace(/\s+/g, ' ');
    return cleaned.split(' ').map(word => {
        if (!word) return "";
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');
}

// Shared helper to generate canonical category filter options with raw ID mapping
export function getNormalizedCategoryFilterOptions(categories) {
    if (!categories || !Array.isArray(categories)) return [];
    
    const map = new Map();
    categories.forEach(c => {
        if (!c.name) return;
        const norm = normalizeCategoryName(c.name);
        if (!map.has(norm)) {
            map.set(norm, { 
                key: norm, 
                label: norm, 
                rawIds: [String(c.id)],
                rawNames: [c.name]
            });
        } else {
            const existing = map.get(norm);
            if (!existing.rawIds.includes(String(c.id))) {
                existing.rawIds.push(String(c.id));
            }
            if (!existing.rawNames.includes(c.name)) {
                existing.rawNames.push(c.name);
            }
        }
    });
    
    const arr = Array.from(map.values());
    arr.sort((a, b) => a.label.localeCompare(b.label));
    return arr;
}

// ─────────────────────────────────────────────
// SCHEMA MIGRATION: Flatten nested categories/students to institute level
// ─────────────────────────────────────────────
export async function migrateToNewSchema(instituteId, onProgress = () => { }) {
    try {
        // Check if migration already done
        const statusRef = doc(db, "institutes", instituteId, "migrationStatus", "v2");
        const statusSnap = await getDoc(statusRef);
        if (statusSnap.exists() && statusSnap.data().completed) {
            log.debug("Migration already completed for this institute");
            return { success: true, message: "Already migrated" };
        }

        onProgress("Starting migration...");

        const batch = writeBatch(db);
        let categoriesCount = 0;
        let studentsCount = 0;

        // Step 1: Migrate categories from teams/{teamId}/categories to institutes/{id}/categories
        onProgress("Migrating categories...");
        const teamsSnap = await getDocs(collection(db, "institutes", instituteId, "teams"));

        for (const teamDoc of teamsSnap.docs) {
            const teamId = teamDoc.id;
            const categoriesSnap = await getDocs(
                collection(db, "institutes", instituteId, "teams", teamId, "categories")
            );

            for (const catDoc of categoriesSnap.docs) {
                const catData = catDoc.data();
                const catName = catData.name || 'Unnamed Category';
                const normalizedCatId = catName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || catDoc.id;
                const newCatRef = doc(collection(db, "institutes", instituteId, "categories"), normalizedCatId);

                // Merge class arrays if category already exists
                let mergedClasses = [...new Set([...(catData.classes || [])])];
                const existingCatSnap = await getDoc(newCatRef);
                if (existingCatSnap.exists()) {
                    const existingClasses = existingCatSnap.data().classes || [];
                    mergedClasses = [...new Set([...existingClasses, ...mergedClasses])];
                }

                batch.set(newCatRef, {
                    ...catData,
                    name: catName,
                    classes: mergedClasses,
                    migratedFrom: `teams/${teamId}/categories/${catDoc.id}`,
                    migratedAt: new Date()
                }, { merge: true });

                categoriesCount++;

                // Step 2: Migrate students from teams/{teamId}/categories/{catId}/students to institutes/{id}/students
                onProgress(`Migrating students from ${catName}...`);
                const studentsSnap = await getDocs(
                    collection(db, "institutes", instituteId, "teams", teamId, "categories", catDoc.id, "students")
                );

                for (const stuDoc of studentsSnap.docs) {
                    const stuData = stuDoc.data();

                    // Create new student record with categoryId and classId
                    const newStuRef = doc(collection(db, "institutes", instituteId, "students"));
                    batch.set(newStuRef, {
                        ...stuData,
                        categoryId: normalizedCatId,
                        categoryName: catName,
                        classId: stuData.class || stuData.classId || "General",
                        teamId: teamId,
                        migratedFrom: `teams/${teamId}/categories/${catDoc.id}/students/${stuDoc.id}`,
                        migratedAt: new Date()
                    });

                    studentsCount++;
                }
            }
        }

        // Commit batch
        onProgress("Saving migrated data...");
        await batch.commit();

        // Mark migration as complete
        const completionRef = doc(db, "institutes", instituteId, "migrationStatus", "v2");
        await setDoc(completionRef, {
            completed: true,
            completedAt: new Date(),
            categoriesMigrated: categoriesCount,
            studentsMigrated: studentsCount,
            version: "2.0"
        });

        onProgress(`Migration complete! ${categoriesCount} categories, ${studentsCount} students migrated.`);
        return {
            success: true,
            message: `Migration complete! ${categoriesCount} categories, ${studentsCount} students migrated.`,
            stats: { categoriesCount, studentsCount }
        };

    } catch (error) {
        console.error("Migration error:", error);
        onProgress(`Migration failed: ${error.message}`);
        throw error;
    }
}

const metadataUpdateDebounceTimers = new Map();

async function runMetadataUpdate(id) {
    const item = metadataUpdateDebounceTimers.get(id);
    if (!item) return;
    metadataUpdateDebounceTimers.delete(id);
    try {
        const res = await _performUpdateDashboardMetadata(id);
        item.pendingResolves.forEach(r => r(res));
    } catch (err) {
        item.pendingRejects.forEach(rj => rj(err));
    }
}

export async function updateDashboardMetadata(instituteId) {
    if (!instituteId) return;

    return new Promise((resolve, reject) => {
        if (metadataUpdateDebounceTimers.has(instituteId)) {
            const existing = metadataUpdateDebounceTimers.get(instituteId);
            clearTimeout(existing.timer);
            existing.pendingResolves.push(resolve);
            existing.pendingRejects.push(reject);
            existing.timer = setTimeout(() => runMetadataUpdate(instituteId), 350);
            return;
        }

        const pendingResolves = [resolve];
        const pendingRejects = [reject];

        const timer = setTimeout(() => runMetadataUpdate(instituteId), 350);
        metadataUpdateDebounceTimers.set(instituteId, { timer, pendingResolves, pendingRejects });
    });
}

async function _performUpdateDashboardMetadata(instituteId) {
    try {
        // Fetch collections in parallel using one-shot getDocs

        const [studentsSnap, teamsSnap, programsSnap, categoriesSnap, judgesSnap, resultsSnap, countSnap] = await Promise.all([
            getDocs(collection(db, "institutes", instituteId, "students")),
            getDocs(collection(db, "institutes", instituteId, "teams")),
            getDocs(collection(db, "institutes", instituteId, "programs")),
            getDocs(collection(db, "institutes", instituteId, "categories")),
            getDocs(collection(db, "institutes", instituteId, "judges")),
            getDocs(collection(db, "institutes", instituteId, "results")),
            getCountFromServer(collection(db, "institutes", instituteId, "students"))
        ]);

        const students = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const teams = teamsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const programs = programsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const categories = categoriesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const judges = judgesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const results = resultsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        const isMale = (g) => {
            const val = (g || '').toString().trim().toLowerCase();
            return val === 'male' || val === 'm' || val === 'boy' || val === 'boys';
        };
        const isFemale = (g) => {
            const val = (g || '').toString().trim().toLowerCase();
            return val === 'female' || val === 'f' || val === 'girl' || val === 'girls';
        };
        const totalStudents = Math.max(countSnap.data()?.count || 0, students.length);
        const maleCount = students.filter(s => isMale(s.gender)).length;
        const femaleCount = students.filter(s => isFemale(s.gender)).length;
        const totalCompetitions = programs.length;
        const totalTeams = teams.length;
        const totalCategories = categories.length;
        const totalJudges = judges.length;

        const stagesSet = new Set(programs.map(p => p.programLocation).filter(Boolean));
        const totalStages = stagesSet.size;

        const stageProgramCount = programs.filter(p => {
            const loc = (p.programLocation || p.location || '').trim().toLowerCase();
            return loc === 'stage';
        }).length;

        const offStageProgramCount = programs.filter(p => {
            const loc = (p.programLocation || p.location || '').trim().toLowerCase();
            return loc === 'off stage';
        }).length;

        const individualProgramCount = programs.filter(p => {
            const pType = (p.programType || p.type || 'individual').toLowerCase();
            return pType === 'individual';
        }).length;

        const groupProgramCount = programs.filter(p => {
            const pType = (p.programType || p.type || 'individual').toLowerCase();
            return pType === 'group';
        }).length;

        const generalProgramCount = programs.filter(p => {
            const pType = (p.programType || p.type || 'individual').toLowerCase();
            return pType === 'general';
        }).length;

        const progMap = new Map(programs.map(p => [p.id, p]));
        const teamMap = new Map(teams.map(t => [String(t.id), t]));

        // 2. Real-time Live Team Leaderboard
        const teamPoints = new Map();
        const publicTeamPoints = new Map();
        teams.forEach(t => {
            teamPoints.set(String(t.id), 0);
            publicTeamPoints.set(String(t.id), 0);
        });

        results.forEach(r => {
            if (r.status === 'published') {
                const prog = progMap.get(r.programId);
                if (prog && prog.leaderboardEnabled === false) return;

                if (Array.isArray(r.marksData) && r.marksData.length > 0) {
                    r.marksData.forEach(w => {
                        if (w.teamId && w.teamId !== 'teamless' && w.totalPoints > 0) {
                            const tid = String(w.teamId);
                            const current = teamPoints.get(tid) || 0;
                            teamPoints.set(tid, current + (w.totalPoints || 0));
                            if (r.publicReleased === true) {
                                const currentPub = publicTeamPoints.get(tid) || 0;
                                publicTeamPoints.set(tid, currentPub + (w.totalPoints || 0));
                            }
                        }
                    });
                } else if (Array.isArray(r.winners)) {
                    r.winners.forEach(w => {
                        if (w.teamId && w.teamId !== 'teamless') {
                            const tid = String(w.teamId);
                            const current = teamPoints.get(tid) || 0;
                            teamPoints.set(tid, current + (w.marks || 0));
                            if (r.publicReleased === true) {
                                const currentPub = publicTeamPoints.get(tid) || 0;
                                publicTeamPoints.set(tid, currentPub + (w.marks || 0));
                            }
                        }
                    });
                }
            }
        });

        const sortedTeams = teams.map(t => ({
            id: String(t.id),
            name: t.name,
            points: teamPoints.get(String(t.id)) || 0
        })).sort((a, b) => b.points - a.points);

        const publicSortedTeams = teams.map(t => ({
            id: String(t.id),
            name: t.name,
            points: publicTeamPoints.get(String(t.id)) || 0
        })).sort((a, b) => b.points - a.points);

        // 3. Radar Chart (Participants By Team)
        const teamCounts = new Map();
        teams.forEach(t => {
            teamCounts.set(String(t.id), 0);
        });
        students.forEach(s => {
            let teamId = s.teamId ? String(s.teamId).trim() : null;
            if (teamId && !teamCounts.has(teamId)) {
                const matchedTeam = Array.from(teamMap.values()).find(t =>
                    t.name && t.name.toLowerCase().trim() === teamId.toLowerCase()
                );
                if (matchedTeam) teamId = String(matchedTeam.id);
            }
            if (!teamId && s.teamName) {
                const matchedTeam = Array.from(teamMap.values()).find(t =>
                    t.name && t.name.toLowerCase().trim() === s.teamName.toLowerCase().trim()
                );
                if (matchedTeam) teamId = String(matchedTeam.id);
            }
            if (teamId && teamCounts.has(teamId)) {
                const current = teamCounts.get(teamId) || 0;
                teamCounts.set(teamId, current + 1);
            }
        });

        const radarChartData = {
            labels: [...teamCounts.keys()].map(id => teamMap.get(id)?.name || 'Unknown'),
            data: [...teamCounts.values()]
        };

        // 4. Bar Chart (Participants By Category)
        const catCounts = new Map();
        categories.forEach(c => {
            if (c.name) catCounts.set(c.name, 0);
        });
        students.forEach(s => {
            // Find category matching case-insensitively by ID or name
            const cat = categories.find(c => {
                const sCatId = s.categoryId ? s.categoryId.toString().toLowerCase().trim() : '';
                const sCatName = s.categoryName ? s.categoryName.toString().toLowerCase().trim() : '';
                const cId = c.id ? c.id.toString().toLowerCase().trim() : '';
                const cName = c.name ? c.name.toString().toLowerCase().trim() : '';

                return (sCatId && (cId === sCatId || cName === sCatId)) ||
                    (sCatName && (cId === sCatName || cName === sCatName));
            });

            const resolvedCatName = cat?.name || s.categoryName || 'General';

            // Match the resolved name case-insensitively to the initialized keys in catCounts to avoid duplicates
            let matchedKey = null;
            const targetLower = resolvedCatName.toLowerCase().trim();
            for (const key of catCounts.keys()) {
                if (key.toLowerCase().trim() === targetLower) {
                    matchedKey = key;
                    break;
                }
            }

            const finalKey = matchedKey || resolvedCatName.trim();
            if (finalKey) {
                const current = catCounts.get(finalKey) || 0;
                catCounts.set(finalKey, current + 1);
            }
        });


        const barChartData = {
            labels: [...catCounts.keys()],
            data: [...catCounts.values()]
        };

        const publishedCount = results.filter(r => r.status === 'published').length;
        const publicPublishedCount = results.filter(r => r.status === 'published' && r.publicReleased === true).length;

        // 5. Category Performance Aggregation
        const teamSet = new Set();
        const publicTeamSet = new Set();
        teams.forEach(t => { teamSet.add(String(t.id)); publicTeamSet.add(String(t.id)); });
        const categoryMap = {};
        const publicCategoryMap = {};
        const processedProgramIds = new Set();

        results.forEach(r => {
            if (r.status !== 'published' || r.publicDisabled === true) return;
            const prog = programs.find(p => p.id === r.programId);
            if (prog && prog.leaderboardEnabled === false) return;

            const progKey = r.programId || r.id;
            if (processedProgramIds.has(progKey)) return;
            processedProgramIds.add(progKey);

            const catName = r.categoryName ? normalizeCategoryName(r.categoryName) : '';
            if (!catName) return;

            if (!categoryMap[catName]) categoryMap[catName] = {};
            if (!publicCategoryMap[catName]) publicCategoryMap[catName] = {};

            if (Array.isArray(r.marksData) && r.marksData.length > 0) {
                r.marksData.forEach(w => {
                    if (w.teamId && w.teamId !== 'teamless' && w.totalPoints > 0) {
                        const tid = String(w.teamId);
                        const pts = Number(w.totalPoints || 0);
                        categoryMap[catName][tid] = (categoryMap[catName][tid] || 0) + pts;
                        teamSet.add(tid);
                        if (r.publicReleased === true) {
                            publicCategoryMap[catName][tid] = (publicCategoryMap[catName][tid] || 0) + pts;
                            publicTeamSet.add(tid);
                        }
                    }
                });
            } else if (Array.isArray(r.winners)) {
                r.winners.forEach(w => {
                    if (w.teamId && w.teamId !== 'teamless' && w.marks > 0) {
                        const tid = String(w.teamId);
                        const pts = Number(w.marks || 0);
                        categoryMap[catName][tid] = (categoryMap[catName][tid] || 0) + pts;
                        teamSet.add(tid);
                        if (r.publicReleased === true) {
                            publicCategoryMap[catName][tid] = (publicCategoryMap[catName][tid] || 0) + pts;
                            publicTeamSet.add(tid);
                        }
                    }
                });
            }
        });

        const categoryNames = Object.keys(categoryMap);
        categoryNames.sort((a, b) => a.localeCompare(b));

        const categoryPerformance = categoryNames.map(catName => {
            const teamScoresObj = categoryMap[catName] || {};
            const teamList = Array.from(teamSet).map(id => ({
                name: teamMap.get(id)?.name || 'Unknown',
                points: teamScoresObj[id] || 0
            }));
            teamList.sort((a, b) => b.points - a.points);
            computeDenseRanking(teamList, t => t.points, 'rank');

            const maxPoints = Math.max(...teamList.map(t => t.points), 1);
            const processedTeams = teamList.map(t => ({
                ...t,
                pct: t.points > 0 ? Math.min(Math.round((t.points / maxPoints) * 100), 100) : 0
            }));

            return {
                categoryName: catName,
                teams: processedTeams
            };
        });

        const publicCategoryNames = Object.keys(publicCategoryMap);
        publicCategoryNames.sort((a, b) => a.localeCompare(b));

        const publicCategoryPerformance = publicCategoryNames.map(catName => {
            const teamScoresObj = publicCategoryMap[catName] || {};
            const teamList = Array.from(publicTeamSet).map(id => ({
                name: teamMap.get(id)?.name || 'Unknown',
                points: teamScoresObj[id] || 0
            }));
            teamList.sort((a, b) => b.points - a.points);
            computeDenseRanking(teamList, t => t.points, 'rank');

            const maxPoints = Math.max(...teamList.map(t => t.points), 1);
            const processedTeams = teamList.map(t => ({
                ...t,
                pct: t.points > 0 ? Math.min(Math.round((t.points / maxPoints) * 100), 100) : 0
            }));

            return {
                categoryName: catName,
                teams: processedTeams
            };
        });

        // 6. Latest 4 Published Results
        const publishedResultsList = results.filter(r => r.status === 'published' && r.publicDisabled !== true);
        publishedResultsList.sort((a, b) => {
            const timeA = a.publishedAt?.seconds || a.updatedAt?.seconds || 0;
            const timeB = b.publishedAt?.seconds || b.updatedAt?.seconds || 0;
            return timeB - timeA;
        });

        const latestPublishedResults = publishedResultsList.map(r => {
            const prog = programs.find(p => p.id === r.programId);
            const progCode = r.programCode || prog?.code || r.programNumber || '';
            const progName = r.programName || prog?.name || 'Competition';
            const catName = r.categoryName || prog?.categoryName || '';

            let topWinnerName = '';
            let topTeamName = '';

            if (Array.isArray(r.marksData) && r.marksData.length > 0) {
                const sorted = [...r.marksData].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
                if (sorted[0]) {
                    topWinnerName = sorted[0].studentName || 'Winner';
                    topTeamName = sorted[0].teamId ? (teamMap.get(sorted[0].teamId)?.name || sorted[0].teamName) : (sorted[0].teamName || '');
                }
            } else if (Array.isArray(r.winners) && r.winners.length > 0) {
                const sorted = [...r.winners].sort((a, b) => (b.marks || 0) - (a.marks || 0));
                if (sorted[0]) {
                    topWinnerName = sorted[0].name || sorted[0].studentName || 'Winner';
                    topTeamName = sorted[0].teamId ? (teamMap.get(sorted[0].teamId)?.name || sorted[0].teamName) : (sorted[0].teamName || '');
                }
            }

            return {
                id: r.id,
                programCode: progCode,
                programName: progName,
                categoryName: catName,
                winnerName: topWinnerName,
                winningTeam: topTeamName,
                publishedAt: r.publishedAt?.seconds ? r.publishedAt.seconds * 1000 : Date.now()
            };
        });

        const publicPublishedResultsList = results.filter(r => r.status === 'published' && r.publicReleased === true);
        publicPublishedResultsList.sort((a, b) => {
            const timeA = a.publicPublishedAt?.seconds || a.publishedAt?.seconds || a.updatedAt?.seconds || 0;
            const timeB = b.publicPublishedAt?.seconds || b.publishedAt?.seconds || b.updatedAt?.seconds || 0;
            return timeB - timeA;
        });

        const publicLatestPublishedResults = publicPublishedResultsList.map(r => {
            const prog = programs.find(p => p.id === r.programId);
            const progCode = r.programCode || prog?.code || r.programNumber || '';
            const progName = r.programName || prog?.name || 'Competition';
            const catName = r.categoryName || prog?.categoryName || '';

            let topWinnerName = '';
            let topTeamName = '';

            if (Array.isArray(r.marksData) && r.marksData.length > 0) {
                const sorted = [...r.marksData].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
                if (sorted[0]) {
                    topWinnerName = sorted[0].studentName || 'Winner';
                    topTeamName = sorted[0].teamId ? (teamMap.get(sorted[0].teamId)?.name || sorted[0].teamName) : (sorted[0].teamName || '');
                }
            } else if (Array.isArray(r.winners) && r.winners.length > 0) {
                const sorted = [...r.winners].sort((a, b) => (b.marks || 0) - (a.marks || 0));
                if (sorted[0]) {
                    topWinnerName = sorted[0].name || sorted[0].studentName || 'Winner';
                    topTeamName = sorted[0].teamId ? (teamMap.get(sorted[0].teamId)?.name || sorted[0].teamName) : (sorted[0].teamName || '');
                }
            }

            return {
                id: r.id,
                programCode: progCode,
                programName: progName,
                categoryName: catName,
                winnerName: topWinnerName,
                winningTeam: topTeamName,
                publishedAt: r.publicPublishedAt?.seconds ? r.publicPublishedAt.seconds * 1000 : (r.publishedAt?.seconds ? r.publishedAt.seconds * 1000 : Date.now())
            };
        });

        // Write metadata document
        const metaRef = doc(db, "institutes", instituteId, "metadata", "dashboard");
        await setDoc(metaRef, {
            studentsCount: totalStudents,
            maleStudentsCount: maleCount,
            femaleStudentsCount: femaleCount,
            programsCount: totalCompetitions,
            stageProgramCount: stageProgramCount,
            offStageProgramCount: offStageProgramCount,
            individualProgramCount: individualProgramCount,
            groupProgramCount: groupProgramCount,
            generalProgramCount: generalProgramCount,
            teamsCount: totalTeams,
            categoriesCount: totalCategories,
            judgesCount: totalJudges,
            stagesCount: totalStages,
            publishedResultsCount: publishedCount,
            publicPublishedResultsCount: publicPublishedCount,
            pendingProgramsCount: Math.max(0, totalCompetitions - publishedCount),
            publicPendingProgramsCount: Math.max(0, totalCompetitions - publicPublishedCount),
            overallProgressPct: totalCompetitions > 0 ? Math.round((publishedCount / totalCompetitions) * 100) : 0,
            publicOverallProgressPct: totalCompetitions > 0 ? Math.round((publicPublishedCount / totalCompetitions) * 100) : 0,
            leaderboard: sortedTeams,
            publicLeaderboard: publicSortedTeams,
            categoryPerformance: categoryPerformance,
            publicCategoryPerformance: publicCategoryPerformance,
            latestPublishedResults: latestPublishedResults,
            publicLatestPublishedResults: publicLatestPublishedResults,
            radarChartData: radarChartData,
            barChartData: barChartData,
            lastUpdated: new Date()
        });

        // Keep public directory card counters in sync if a publicFests entry exists
        try {
            const instSnap = await getDoc(doc(db, "institutes", instituteId));
            const evSnap = await getDoc(doc(db, "institutes", instituteId, "metadata", "eventConfig")).catch(() => null);
            if (instSnap.exists()) {
                await syncPublicFestEntry(
                    instituteId,
                    instSnap.data(),
                    evSnap && evSnap.exists() ? evSnap.data() : null,
                    { publicPublishedResultsCount: publicPublishedCount, programsCount: totalCompetitions }
                );
            }
        } catch (_) { }

        log.debug("Dashboard metadata successfully updated!");
    } catch (e) {
        console.error("Error updating dashboard metadata:", e);
    }
}

export async function migrateParticipantCounts(instituteId) {
    if (!instituteId) return;
    try {
        const teamsSnap = await getDocs(collection(db, "institutes", instituteId, "teams"));
        const activeTeamIds = new Set(teamsSnap.docs.map(d => d.id));

        const progSnap = await getDocs(collection(db, "institutes", instituteId, "programs"));
        const batch = writeBatch(db);

        for (const progDoc of progSnap.docs) {
            const progId = progDoc.id;
            const progData = progDoc.data();
            const pType = (progData.programType || progData.type || 'individual').toLowerCase();
            const regType = (pType === 'general') ? (progData.registrationType || 'individual') : pType;
            const isGroup = pType === 'group' || regType === 'group';

            const partSnap = await getDocs(collection(db, "institutes", instituteId, "programs", progId, "participants"));
            let count = 0;

            if (isGroup) {
                partSnap.forEach(d => {
                    const data = d.data();
                    if (data.teamId && !activeTeamIds.has(data.teamId)) return;
                    if (Array.isArray(data.groups)) {
                        count += data.groups.length;
                    } else if (data.type === 'group' || (data.type === 'general' && regType === 'group')) {
                        count++;
                    }
                });
            } else {
                partSnap.forEach(d => {
                    const data = d.data();
                    if (data.teamId && !activeTeamIds.has(data.teamId)) return;
                    if (data.type === 'individual') count++;
                });
            }

            batch.update(progDoc.ref, { participantCount: count });
        }

        await batch.commit();
        log.debug("Migration complete: All participantCount fields successfully updated!");
    } catch (e) {
        console.error("Migration failed:", e);
    }
}

window.normalizeTeamId = function (teamId) {
    return teamId === "teamless" ? "" : (teamId || "");
};

window.runTeamIdMigration = async function () {
    try {
        if (!window.currentInstituteId) {
            console.error("Migration failed: window.currentInstituteId is not set. Are you logged in?");
            return;
        }
        log.debug("Starting teamId normalization migration...");
        const programsSnap = await getDocs(collection(db, "institutes", window.currentInstituteId, "programs"));
        let migratedCount = 0;
        const batch = writeBatch(db);

        for (const progDoc of programsSnap.docs) {
            const progId = progDoc.id;
            const partSnap = await getDocs(collection(db, "institutes", window.currentInstituteId, "programs", progId, "participants"));

            partSnap.forEach(partDoc => {
                const data = partDoc.data();
                if (data.teamId === "teamless") {
                    batch.update(partDoc.ref, {
                        teamId: "",
                        teamName: "No Team"
                    });
                    migratedCount++;
                }
            });
        }

        if (migratedCount > 0) {
            await batch.commit();
            log.debug(`Migration complete! Successfully updated ${migratedCount} participant documents.`);
        } else {
            log.debug("Migration complete: No corrupted 'teamless' documents were found.");
        }
    } catch (e) {
        console.error("Migration failed due to an error:", e);
    }
};

export async function cleanupOrphanedTeamData(instituteId) {
    if (!instituteId) return;
    try {
        log.debug("Starting deep orphan data cleanup for institute:", instituteId);

        const teamsSnap = await getDocs(collection(db, "institutes", instituteId, "teams"));
        const activeTeamIds = new Set(teamsSnap.docs.map(d => d.id));

        const studentsSnap = await getDocs(collection(db, "institutes", instituteId, "students"));
        const activeStudentIds = new Set(studentsSnap.docs.map(d => d.id));

        const batch = writeBatch(db);
        let operationsCount = 0;

        const progsSnap = await getDocs(collection(db, "institutes", instituteId, "programs"));

        for (const progDoc of progsSnap.docs) {
            const progId = progDoc.id;
            const partSnap = await getDocs(collection(db, "institutes", instituteId, "programs", progId, "participants"));

            partSnap.forEach(partDoc => {
                const data = partDoc.data();
                let shouldDelete = false;

                if (data.type === 'individual') {
                    if ((data.studentId && !activeStudentIds.has(data.studentId)) || (data.teamId && !activeTeamIds.has(data.teamId))) {
                        shouldDelete = true;
                    }
                } else if (data.type === 'group' || Array.isArray(data.groups)) {
                    if (data.teamId && !activeTeamIds.has(data.teamId)) {
                        shouldDelete = true;
                    } else if (Array.isArray(data.groups)) {
                        const filteredGroups = data.groups.map(g => ({
                            ...g,
                            members: (g.members || []).filter(m => !m.studentId || activeStudentIds.has(m.studentId))
                        })).filter(g => g.members && g.members.length > 0);

                        // De-duplicate identical group objects inside groups array
                        const seenGroupKeys = new Set();
                        const uniqueGroups = [];
                        filteredGroups.forEach(g => {
                            const memberKey = (g.members || []).map(m => m.studentId).sort().join('-');
                            const groupKey = `${(g.name || '').trim().toLowerCase()}_${memberKey}`;
                            if (!seenGroupKeys.has(groupKey)) {
                                seenGroupKeys.add(groupKey);
                                uniqueGroups.push(g);
                            }
                        });

                        if (uniqueGroups.length === 0) {
                            shouldDelete = true;
                        } else if (uniqueGroups.length !== data.groups.length || JSON.stringify(uniqueGroups) !== JSON.stringify(data.groups)) {
                            batch.update(partDoc.ref, { groups: uniqueGroups, updatedAt: serverTimestamp() });
                            operationsCount++;
                        }
                    }
                }

                if (shouldDelete) {
                    batch.delete(partDoc.ref);
                    operationsCount++;
                }

            });
        }

        const resultsSnap = await getDocs(collection(db, "institutes", instituteId, "results"));
        for (const resDoc of resultsSnap.docs) {
            const resData = resDoc.data();
            if (Array.isArray(resData.marksData) && resData.marksData.length > 0) {
                const cleanMarksData = resData.marksData.filter(m => {
                    if (m.teamId && !activeTeamIds.has(m.teamId)) return false;
                    if (m.studentId && !activeStudentIds.has(m.studentId)) return false;
                    return true;
                });

                if (cleanMarksData.length === 0) {
                    batch.delete(resDoc.ref);
                    operationsCount++;
                } else if (cleanMarksData.length !== resData.marksData.length) {
                    batch.update(resDoc.ref, {
                        marksData: cleanMarksData,
                        participantCount: cleanMarksData.length,
                        updatedAt: serverTimestamp()
                    });
                    operationsCount++;
                }
            }
        }

        if (operationsCount > 0) {
            await batch.commit();
            log.debug(`Deep orphan cleanup completed: ${operationsCount} orphan items purged.`);
        }

        await migrateParticipantCounts(instituteId);
        await migrateTeamMemberCounts(instituteId);

    } catch (err) {
        console.error("Deep orphan data cleanup failed:", err);
    }
}


export async function migrateTeamMemberCounts(instituteId) {
    if (!instituteId) return;
    try {
        const teamsSnap = await getDocs(collection(db, "institutes", instituteId, "teams"));
        const studentsSnap = await getDocs(collection(db, "institutes", instituteId, "students"));
        const batch = writeBatch(db);

        const teamCounts = new Map();
        const teamById = new Map(teamsSnap.docs.map(d => [d.id, d.data().name]));
        studentsSnap.forEach(s => {
            const data = s.data();
            let tid = data.teamId ? String(data.teamId).trim() : null;
            if (tid && !teamById.has(tid)) {
                const matched = Array.from(teamById.entries()).find(([id, name]) =>
                    name && name.toLowerCase().trim() === tid.toLowerCase()
                );
                if (matched) tid = matched[0];
            }
            if (!tid && data.teamName) {
                const matched = Array.from(teamById.entries()).find(([id, name]) =>
                    name && name.toLowerCase().trim() === data.teamName.toLowerCase().trim()
                );
                if (matched) tid = matched[0];
            }
            if (tid) {
                teamCounts.set(tid, (teamCounts.get(tid) || 0) + 1);
            }
        });

        teamsSnap.forEach(teamDoc => {
            const count = teamCounts.get(teamDoc.id) || 0;
            batch.update(teamDoc.ref, { memberCount: count });
        });

        await batch.commit();
        log.debug("Migration complete: All team memberCount fields successfully updated!");
    } catch (e) {
        console.error("Team member counts migration failed:", e);
    }
}

const CACHE_TTL = 30 * 60 * 1000; // 30 minutes in milliseconds

function isCacheValid(cacheObj) {
    return cacheObj && cacheObj.data && cacheObj.lastFetched && (Date.now() - cacheObj.lastFetched < CACHE_TTL);
}

export function setCachedTeams(instituteId, data) {
    const key = `melad_cached_teams_${instituteId}`;
    const cacheObj = { data, lastFetched: Date.now() };
    window.cachedTeams = cacheObj;
    try {
        localStorage.setItem(key, JSON.stringify(cacheObj));
    } catch (e) {
        console.error("Failed to write teams cache to localStorage:", e);
    }
}

export function setCachedCategories(instituteId, data) {
    const key = `melad_cached_categories_${instituteId}`;
    const cacheObj = { data, lastFetched: Date.now() };
    window.cachedCategories = cacheObj;
    try {
        localStorage.setItem(key, JSON.stringify(cacheObj));
    } catch (e) {
        console.error("Failed to write categories cache to localStorage:", e);
    }
}

export function setCachedPrograms(instituteId, data) {
    const key = `melad_cached_programs_${instituteId}`;
    const cacheObj = { data, lastFetched: Date.now() };
    window.cachedPrograms = cacheObj;
    try {
        localStorage.setItem(key, JSON.stringify(cacheObj));
    } catch (e) {
        console.error("Failed to write programs cache to localStorage:", e);
    }
}

const OVERVIEW_CACHE_TTL = 60 * 1000; // 60 seconds TTL

export function isOverviewCacheValid(cacheObj) {
    return cacheObj && cacheObj.data && cacheObj.lastFetched && (Date.now() - cacheObj.lastFetched < OVERVIEW_CACHE_TTL);
}

export function setCachedProgramOverview(instituteId, data) {
    const instId = instituteId || window.currentInstituteId;
    if (!instId) return;
    const key = `melad_cached_program_overview_${instId}`;
    const cacheObj = { data, lastFetched: Date.now() };
    window.cachedProgramOverview = cacheObj;
    try {
        localStorage.setItem(key, JSON.stringify(cacheObj));
    } catch (e) {
        console.error("Failed to write program overview cache to localStorage:", e);
    }
}

export function invalidateProgramOverviewCache(instituteId) {
    const instId = instituteId || window.currentInstituteId;
    window.cachedProgramOverview = null;
    try {
        if (instId) {
            localStorage.removeItem(`melad_cached_program_overview_${instId}`);
        }
    } catch (e) { }
}

export function getCachedProgramOverview(instituteId) {
    const instId = instituteId || window.currentInstituteId;
    if (!instId) return null;
    const key = `melad_cached_program_overview_${instId}`;

    if (isOverviewCacheValid(window.cachedProgramOverview)) {
        return window.cachedProgramOverview.data;
    }
    try {
        const local = localStorage.getItem(key);
        if (local) {
            const parsed = JSON.parse(local);
            if (isOverviewCacheValid(parsed)) {
                window.cachedProgramOverview = parsed;
                return parsed.data;
            }
        }
    } catch (e) {
        console.error("Error loading program overview cache from localStorage:", e);
    }
    return null;
}

export function invalidateTeamsCache(instituteId) {
    window.cachedTeams = null;
    try {
        localStorage.removeItem(`melad_cached_teams_${instituteId}`);
    } catch (e) { }
    invalidateProgramOverviewCache(instituteId);
}

export function invalidateCategoriesCache(instituteId) {
    window.cachedCategories = null;
    try {
        localStorage.removeItem(`melad_cached_categories_${instituteId}`);
    } catch (e) { }
}

export function invalidateProgramsCache(instituteId) {
    window.cachedPrograms = null;
    try {
        localStorage.removeItem(`melad_cached_programs_${instituteId}`);
    } catch (e) { }
    invalidateProgramOverviewCache(instituteId);
}

export function invalidateStudentsCache(instituteId) {
    window.cachedStudents = null;
    window.cachedStudentsMap = null;
    try {
        const instId = instituteId || window.currentInstituteId;
        if (instId) localStorage.removeItem(`melad_cached_students_${instId}`);
    } catch (e) { }
}

export function setCachedStudents(instituteId, studentsData) {
    const cacheObj = {
        data: studentsData,
        lastFetched: Date.now()
    };
    window.cachedStudents = cacheObj;
    try {
        localStorage.setItem(`melad_cached_students_${instituteId}`, JSON.stringify(cacheObj));
    } catch (e) { }
}

export async function getCachedStudents(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    if (!instId) return [];
    const key = `melad_cached_students_${instId}`;
    if (!forceRefresh) {
        if (isCacheValid(window.cachedStudents)) {
            return window.cachedStudents.data;
        }
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (isCacheValid(parsed)) {
                    window.cachedStudents = parsed;
                    return parsed.data;
                }
            }
        } catch (e) {
            console.error("Error loading students cache from localStorage:", e);
        }
    }
    const snap = await getDocs(collection(db, "institutes", instId, "students"));
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    setCachedStudents(instId, data);
    return data;
}

export async function getCachedStudentsMap(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    const students = await getCachedStudents(instId, forceRefresh);
    const map = new Map();
    (students || []).forEach(s => {
        if (s.id) map.set(s.id, s);
    });
    window.cachedStudentsMap = map;
    return map;
}

export async function getCachedTeams(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    const key = `melad_cached_teams_${instId}`;
    if (!forceRefresh) {
        if (isCacheValid(window.cachedTeams)) {
            return window.cachedTeams.data;
        }
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (isCacheValid(parsed)) {
                    window.cachedTeams = parsed;
                    return parsed.data;
                }
            }
        } catch (e) {
            console.error("Error loading teams cache from localStorage:", e);
        }
    }
    const snap = await getDocs(collection(db, "institutes", instId, "teams"));
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    setCachedTeams(instId, data);
    return data;
}

export async function getCachedCategories(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    const key = `melad_cached_categories_${instId}`;
    if (!forceRefresh) {
        if (isCacheValid(window.cachedCategories)) {
            return sortCategories(window.cachedCategories.data);
        }
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (isCacheValid(parsed)) {
                    window.cachedCategories = parsed;
                    return sortCategories(parsed.data);
                }
            }
        } catch (e) {
            console.error("Error loading categories cache from localStorage:", e);
        }
    }
    const snap = await getDocs(collection(db, "institutes", instId, "categories"));
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const sortedData = sortCategories(data);
    setCachedCategories(instId, sortedData);
    return sortedData;
}

export async function getCachedPrograms(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    const key = `melad_cached_programs_${instId}`;
    if (!forceRefresh) {
        if (isCacheValid(window.cachedPrograms)) {
            return window.cachedPrograms.data;
        }
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (isCacheValid(parsed)) {
                    window.cachedPrograms = parsed;
                    return parsed.data;
                }
            }
        } catch (e) {
            console.error("Error loading programs cache from localStorage:", e);
        }
    }
    const snap = await getDocs(collection(db, "institutes", instId, "programs"));
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    setCachedPrograms(instId, data);
    return data;
}

// ─────────────────────────────────────────────
// CENTRALIZED DIALOGS AND ERROR HANDLING SYSTEM
// ─────────────────────────────────────────────

if (typeof document !== 'undefined') {
    const styleEl = document.createElement('style');
    styleEl.id = 'custom-dialog-styles';
    styleEl.innerHTML = `
        .custom-modal-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(15, 23, 42, 0.65);
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 100000;
            opacity: 0;
            transition: opacity 0.2s ease;
        }
        .custom-modal-dialog {
            background: var(--bg-card, #ffffff);
            border-radius: 20px;
            padding: 1.75rem;
            width: 92%;
            max-width: 440px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 1px rgba(0, 0, 0, 0.1);
            border: 1px solid var(--border-color, #d7e7dd);
            transform: scale(0.95);
            transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
            font-family: 'DM Sans', 'Inter', system-ui, -apple-system, sans-serif;
            color: var(--text-dark, #0a140f);
        }
        .custom-modal-header {
            display: flex;
            align-items: flex-start;
            gap: 1rem;
            margin-bottom: 1.5rem;
        }
        .custom-modal-icon {
            border-radius: 50%;
            width: 42px;
            height: 42px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            font-size: 1.35rem;
        }
        .custom-modal-title {
            margin: 0 0 0.35rem 0;
            font-size: 1.15rem;
            font-weight: 700;
            color: var(--text-dark, #0a140f);
            line-height: 1.3;
        }
        .custom-modal-message {
            margin: 0;
            font-size: 0.9rem;
            color: var(--text-muted, #4b6356);
            line-height: 1.5;
            white-space: pre-line;
        }
        .custom-modal-actions {
            display: flex;
            gap: 0.75rem;
            justify-content: flex-end;
        }
        .custom-dialog-btn {
            min-height: 38px;
            font-weight: 600;
            padding: 0.5rem 1.25rem;
            font-size: 0.875rem;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.2s ease;
            font-family: inherit;
        }
        .custom-dialog-btn-secondary {
            background: var(--bg-main, #f4faf6);
            color: var(--text-dark, #0a140f);
            border: 1px solid var(--border-color, #d7e7dd);
        }
        .custom-dialog-btn-secondary:hover {
            background: var(--bg-light, #ecfdf5);
            border-color: var(--primary, #16a34a);
        }
        .custom-dialog-btn-primary {
            background: var(--accent-gradient, linear-gradient(135deg, #16a34a 0%, #059669 100%));
            color: #ffffff;
            border: none;
        }
        .custom-dialog-btn-primary:hover {
            filter: brightness(1.06);
            box-shadow: 0 4px 12px rgba(22, 163, 74, 0.28);
        }
        .custom-dialog-btn-danger {
            background: #dc2626;
            color: #ffffff;
            border: none;
        }
        .custom-dialog-btn-danger:hover {
            background: #b91c1c;
            box-shadow: 0 4px 12px rgba(220, 38, 38, 0.25);
        }
    `;
    document.head.appendChild(styleEl);
}

if (typeof window !== 'undefined') {
    window.escapeHTML = escapeHTML;
    window.safeJsonParse = safeJsonParse;
    window.formatErrorMessage = formatErrorMessage;
    window.copyTextToClipboard = async function (text) {
        const value = String(text ?? '');
        if (!value) return false;
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(value);
                return true;
            } catch (_) {
                // Fall through to execCommand fallback
            }
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        } catch (_) {
            return false;
        }
    };
}

let __activeDialogCount = 0;
let __savedBodyOverflow = '';
let __dialogIdSeq = 0;

function lockBodyScrollForDialog() {
    if (__activeDialogCount === 0) {
        __savedBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
    }
    __activeDialogCount += 1;
}

function unlockBodyScrollForDialog() {
    __activeDialogCount = Math.max(0, __activeDialogCount - 1);
    if (__activeDialogCount === 0) {
        document.body.style.overflow = __savedBodyOverflow;
    }
}

function mountCustomDialog({
    title,
    message,
    icon,
    iconBg,
    iconColor,
    role = 'dialog',
    dismissValue = null,
    contentHtml = '',
    actionsHtml = '',
    onReady
}) {
    return new Promise((resolve) => {
        const uid = ++__dialogIdSeq;
        const titleId = `fest-dlg-title-${uid}`;
        const msgId = `fest-dlg-msg-${uid}`;
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        const overlay = document.createElement('div');
        overlay.className = 'custom-modal-overlay';
        overlay.setAttribute('role', 'presentation');

        const dialog = document.createElement('div');
        dialog.className = 'custom-modal-dialog';
        dialog.setAttribute('role', role);
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', titleId);
        dialog.setAttribute('aria-describedby', msgId);

        dialog.innerHTML = `
            <div class="custom-modal-header">
                <div class="custom-modal-icon" style="background: ${iconBg}; color: ${iconColor};" aria-hidden="true">
                    ${String(icon || '').trim().startsWith('<svg') ? icon : escapeHTML(icon)}
                </div>
                <div style="flex: 1; min-width: 0;">
                    <h3 id="${titleId}" class="custom-modal-title">${escapeHTML(title)}</h3>
                    <p id="${msgId}" class="custom-modal-message">${escapeHTML(message)}</p>
                    ${contentHtml}
                </div>
            </div>
            <div class="custom-modal-actions">
                ${actionsHtml}
            </div>
        `;

        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        lockBodyScrollForDialog();

        let closed = false;
        let onKeyDown = null;

        const close = (result) => {
            if (closed) return;
            closed = true;
            if (onKeyDown) {
                document.removeEventListener('keydown', onKeyDown, true);
                onKeyDown = null;
            }
            overlay.style.opacity = '0';
            dialog.style.transform = 'scale(0.95)';
            unlockBodyScrollForDialog();
            setTimeout(() => {
                overlay.remove();
                if (previousFocus && document.contains(previousFocus)) {
                    previousFocus.focus({ preventScroll: true });
                }
                resolve(result);
            }, 160);
        };

        requestAnimationFrame(() => {
            overlay.style.opacity = '1';
            dialog.style.transform = 'scale(1)';
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) close(dismissValue);
        });

        onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close(dismissValue);
            } else if (role === 'alertdialog' && e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
                e.preventDefault();
                close(dismissValue);
            }
        };
        document.addEventListener('keydown', onKeyDown, true);

        if (typeof onReady === 'function') {
            onReady(dialog, close);
        }
    });
}

window.customConfirm = function (message, title = "Confirm Action", options = {}) {
    const danger = Boolean(options.danger);
    const okText = options.okText || "Yes, Proceed";
    const cancelText = options.cancelText || "Cancel";
    const icon = options.icon || uiIcon(danger ? "warning" : "command", { size: 20, frame: false });
    const iconBg = options.iconBg || (danger ? "rgba(220, 38, 38, 0.14)" : "var(--accent-light, rgba(22, 163, 74, 0.12))");
    const iconColor = options.iconColor || (danger ? "var(--danger, #dc2626)" : "var(--primary, #16a34a)");
    const okBtnClass = danger ? "custom-dialog-btn-danger" : "custom-dialog-btn-primary";

    return mountCustomDialog({
        title,
        message,
        icon,
        iconBg,
        iconColor,
        role: 'dialog',
        dismissValue: false,
        actionsHtml: `
            <button type="button" data-dlg-action="cancel" class="custom-dialog-btn custom-dialog-btn-secondary">${escapeHTML(cancelText)}</button>
            <button type="button" data-dlg-action="ok" class="custom-dialog-btn ${okBtnClass}">${escapeHTML(okText)}</button>
        `,
        onReady(dialog, close) {
            const cancelBtn = dialog.querySelector('[data-dlg-action="cancel"]');
            const okBtn = dialog.querySelector('[data-dlg-action="ok"]');
            cancelBtn.addEventListener('click', () => close(false));
            okBtn.addEventListener('click', () => close(true));
            (danger ? cancelBtn : okBtn).focus({ preventScroll: true });
        }
    });
};

window.customAlert = function (message, title = "Alert", options = {}) {
    const icon = options.icon || uiIcon("sparkles", { size: 20, frame: false });
    const iconBg = options.iconBg || "var(--accent-light, rgba(22, 163, 74, 0.12))";
    const iconColor = options.iconColor || "var(--primary, #16a34a)";
    const buttonText = options.buttonText || "OK";

    return mountCustomDialog({
        title,
        message,
        icon,
        iconBg,
        iconColor,
        role: 'alertdialog',
        dismissValue: undefined,
        actionsHtml: `
            <button type="button" data-dlg-action="ok" class="custom-dialog-btn custom-dialog-btn-primary" style="width: 100%;">${escapeHTML(buttonText)}</button>
        `,
        onReady(dialog, close) {
            const okBtn = dialog.querySelector('[data-dlg-action="ok"]');
            okBtn.addEventListener('click', () => close(undefined));
            okBtn.focus({ preventScroll: true });
        }
    });
};

window.customPrompt = function (message, defaultValue = "", title = "Input Required", options = {}) {
    const okText = options.okText || "Submit";
    const cancelText = options.cancelText || "Cancel";
    const icon = options.icon || uiIcon("edit", { size: 20, frame: false });
    const iconBg = options.iconBg || "var(--accent-light, rgba(22, 163, 74, 0.12))";
    const iconColor = options.iconColor || "var(--primary, #16a34a)";
    const placeholder = options.placeholder || "Type here...";
    const inputType = options.type === 'number' ? 'number' : 'text';

    return mountCustomDialog({
        title,
        message,
        icon,
        iconBg,
        iconColor,
        role: 'dialog',
        dismissValue: null,
        contentHtml: `
            <input type="${inputType}" data-dlg-input class="form-input" value="${escapeHTML(defaultValue)}" placeholder="${escapeHTML(placeholder)}" style="width: 100%; margin-top: 1rem; min-height: 40px; padding: 0.5rem 0.75rem; border: 1px solid var(--border-color, #d7e7dd); border-radius: 10px; background: var(--bg-main, #f4faf6); color: var(--text-dark, #0a140f); font-family: inherit; font-size: 0.875rem;" />
        `,
        actionsHtml: `
            <button type="button" data-dlg-action="cancel" class="custom-dialog-btn custom-dialog-btn-secondary">${escapeHTML(cancelText)}</button>
            <button type="button" data-dlg-action="ok" class="custom-dialog-btn custom-dialog-btn-primary">${escapeHTML(okText)}</button>
        `,
        onReady(dialog, close) {
            const inputEl = dialog.querySelector('[data-dlg-input]');
            const cancelBtn = dialog.querySelector('[data-dlg-action="cancel"]');
            const okBtn = dialog.querySelector('[data-dlg-action="ok"]');
            cancelBtn.addEventListener('click', () => close(null));
            okBtn.addEventListener('click', () => close(inputEl.value));
            inputEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    close(inputEl.value);
                }
            });
            inputEl.focus({ preventScroll: true });
            if (defaultValue && inputType === 'text') {
                inputEl.setSelectionRange(0, String(defaultValue).length);
            }
        }
    });
};

window.handleError = function (error, context = "operation") {
    console.error(`Error during ${context}:`, error);

    let friendlyMessage = "Something went wrong. Please try again.";
    let msg = (typeof error === 'string') ? error : (error?.message || '');

    if (error && error.code) {
        switch (error.code) {
            case 'permission-denied':
            case 'PERMISSION_DENIED':
                friendlyMessage = "You do not have permission to perform this action.";
                break;
            case 'unavailable':
                friendlyMessage = "Connection problem detected. Please try again.";
                break;
            case 'not-found':
                friendlyMessage = "The requested record could not be found.";
                break;
            case 'already-exists':
                friendlyMessage = "A record with these details already exists.";
                break;
        }
    } else if (msg) {
        if (msg === "unauthenticated") {
            friendlyMessage = "You must be logged in to perform this action.";
        } else if (msg === "deactivated") {
            friendlyMessage = "Your institute account has been deactivated. Please contact the administrator.";
        } else if (msg === "expired") {
            friendlyMessage = "Your institute subscription has expired. Please contact Super Admin.";
        } else if (msg === "permission-denied" || msg.includes("permission") || msg.includes("Permission") || msg.includes("insufficient")) {
            friendlyMessage = "You do not have permission to perform this action.";
        } else if (msg.includes("network") || msg.includes("Network")) {
            friendlyMessage = "Connection problem detected. Please try again.";
        } else if (context === "deleting student") {
            friendlyMessage = "Unable to delete student. Please try again.";
        }
    } else {
        if (context === "deleting student") {
            friendlyMessage = "Unable to delete student. Please try again.";
        }
    }

    window.customAlert(friendlyMessage, "Error Occurred", {
        icon: uiIcon("warning", { size: 20, frame: false }),
        iconBg: "rgba(239, 68, 68, 0.08)",
        iconColor: "#ef4444",
        buttonText: "OK"
    });
};

// Centralized Dense Ranking Calculation
export function computeDenseRanking(items, getScoreFn, rankPropName = 'rank') {
    if (!Array.isArray(items) || items.length === 0) return items;

    // Pre-calculate scores once O(N) to avoid calling getScoreFn repeatedly during N log N sort comparisons
    const scored = items.map(item => ({
        item,
        score: Number(getScoreFn(item) || 0)
    }));

    scored.sort((a, b) => b.score - a.score);

    let currentRank = 0;
    let prevScore = null;

    for (let i = 0; i < scored.length; i++) {
        const entry = scored[i];
        if (entry.score !== prevScore) {
            currentRank++;
            prevScore = entry.score;
        }
        entry.item[rankPropName] = currentRank;
    }
    return items;
}

// Deterministic category sorting based on class structure
function getCategorySortStats(classes) {
    if (!Array.isArray(classes) || classes.length === 0) {
        return { min: 999, max: 999 };
    }
    const nums = [];
    classes.forEach(c => {
        const name = (typeof c === 'string' ? c : (c?.name || '')).trim();
        const nameLower = name.toLowerCase();
        const matches = nameLower.match(/\d+/g);
        if (matches) {
            matches.forEach(m => nums.push(parseInt(m, 10)));
        } else {
            if (nameLower.includes("play")) {
                nums.push(-4);
            } else if (nameLower.includes("nursery")) {
                nums.push(-3);
            } else if (nameLower.includes("lkg") || nameLower.includes("l.k.g")) {
                nums.push(-2);
            } else if (nameLower.includes("ukg") || nameLower.includes("u.k.g")) {
                nums.push(-1);
            } else {
                nums.push(999);
            }
        }
    });
    if (nums.length === 0) return { min: 999, max: 999 };
    return {
        min: Math.min(...nums),
        max: Math.max(...nums)
    };
}

export function sortCategories(categories) {
    if (!Array.isArray(categories)) return [];
    return [...categories].sort((a, b) => {
        const statsA = getCategorySortStats(a.classes);
        const statsB = getCategorySortStats(b.classes);
        if (statsA.min !== statsB.min) {
            return statsA.min - statsB.min;
        }
        if (statsA.max !== statsB.max) {
            return statsA.max - statsB.max;
        }
        const nameA = (a.name || '').toLowerCase();
        const nameB = (b.name || '').toLowerCase();
        if (nameA < nameB) return -1;
        if (nameA > nameB) return 1;
        return 0;
    });
}

// ─────────────────────────────────────────────
// Point Rules & Dynamic Grade Engine Config
// ─────────────────────────────────────────────
export const DEFAULT_GRADES = [
    { name: 'A+', minMark: 90, maxMark: 100, gradePoint: 5 },
    { name: 'A', minMark: 80, maxMark: 89, gradePoint: 4 },
    { name: 'B+', minMark: 70, maxMark: 79, gradePoint: 3 },
    { name: 'B', minMark: 60, maxMark: 69, gradePoint: 2 },
    { name: 'C', minMark: 50, maxMark: 59, gradePoint: 1 }
];

export const DEFAULT_POINTS = {
    individual: {
        first: 10,
        second: 8,
        third: 6
    },
    group: {
        first: 10,
        second: 8,
        third: 6
    },
    general: {
        first: 10,
        second: 8,
        third: 6
    },
    generalIndividual: {
        first: 15,
        second: 10,
        third: 8
    },
    generalGroup: {
        first: 15,
        second: 10,
        third: 8
    },
    grades: DEFAULT_GRADES
};

export function resolveProgramScoringType(program) {
    if (!program) return 'individual';
    const pType = (program.programType || program.type || 'individual').toLowerCase();
    const regType = (program.registrationType || pType).toLowerCase();

    if (pType === 'general') {
        return regType === 'group' ? 'generalGroup' : 'generalIndividual';
    }
    if (pType === 'group') return 'group';
    return 'individual';
}


/**
 * Normalizes point configuration data loaded from Firestore or fallback.
 * Ensures `grades` property exists and is a valid, sorted array of grade objects.
 */
export function normalizePointsConfig(data) {
    if (!data || typeof data !== 'object') {
        return JSON.parse(JSON.stringify(DEFAULT_POINTS));
    }
    const config = { ...data };
    if (!config.individual) config.individual = { ...DEFAULT_POINTS.individual };
    else config.individual = { ...DEFAULT_POINTS.individual, ...config.individual };
    
    if (!config.group) config.group = { ...DEFAULT_POINTS.group };
    else config.group = { ...DEFAULT_POINTS.group, ...config.group };
    
    // Maintain legacy general if it exists
    if (config.general) {
        config.general = { ...DEFAULT_POINTS.general, ...config.general };
    }

    // Explicit activation check
    if (config.generalIndividual || config.generalGroup) {
        if (!config.generalIndividual) config.generalIndividual = { ...DEFAULT_POINTS.generalIndividual };
        else config.generalIndividual = { ...DEFAULT_POINTS.generalIndividual, ...config.generalIndividual };
        
        if (!config.generalGroup) config.generalGroup = { ...DEFAULT_POINTS.generalGroup };
        else config.generalGroup = { ...DEFAULT_POINTS.generalGroup, ...config.generalGroup };
    } else if (config.general) {
        // Fallback to legacy
        config.generalIndividual = { ...config.general };
        config.generalGroup = { ...config.general };
    } else {
        // Fallback to default
        config.generalIndividual = { ...DEFAULT_POINTS.generalIndividual };
        config.generalGroup = { ...DEFAULT_POINTS.generalGroup };
    }

    if (!Array.isArray(config.grades) || config.grades.length === 0) {
        config.grades = JSON.parse(JSON.stringify(DEFAULT_GRADES));
    } else {
        // Clean and sanitize grade items
        config.grades = config.grades.map(g => ({
            name: String(g.name || '').trim(),
            minMark: Number(g.minMark),
            maxMark: Number(g.maxMark),
            gradePoint: Number(g.gradePoint || 0)
        })).filter(g => g.name !== '' && !isNaN(g.minMark) && !isNaN(g.maxMark));
    }

    // Keep grades sorted by minMark descending
    config.grades.sort((a, b) => b.minMark - a.minMark);
    return config;
}

/**
 * Validates a list of grade objects according to institutional grading rules.
 * Checks for range bounds (0-100), min <= max, non-overlapping mark ranges, and unique names.
 */
export function validateGradesConfig(gradesList) {
    if (!Array.isArray(gradesList) || gradesList.length === 0) {
        return { valid: false, message: "At least one grade definition is required." };
    }

    const seenNames = new Set();
    const sorted = [...gradesList].map(g => ({
        name: String(g.name || '').trim(),
        minMark: Number(g.minMark),
        maxMark: Number(g.maxMark),
        gradePoint: Number(g.gradePoint)
    }));

    for (let i = 0; i < sorted.length; i++) {
        const g = sorted[i];
        if (!g.name) {
            return { valid: false, message: `Grade row #${i + 1} has an empty grade name.` };
        }
        const lowerName = g.name.toLowerCase();
        if (seenNames.has(lowerName)) {
            return { valid: false, message: `Duplicate grade name "${g.name}" is not allowed.` };
        }
        seenNames.add(lowerName);

        if (isNaN(g.minMark) || g.minMark < 0 || g.minMark > 100) {
            return { valid: false, message: `Grade "${g.name}" minimum mark must be between 0 and 100.` };
        }
        if (isNaN(g.maxMark) || g.maxMark < 0 || g.maxMark > 100) {
            return { valid: false, message: `Grade "${g.name}" maximum mark must be between 0 and 100.` };
        }
        if (g.minMark > g.maxMark) {
            return { valid: false, message: `Grade "${g.name}" minimum mark (${g.minMark}) cannot be greater than maximum mark (${g.maxMark}).` };
        }
        if (isNaN(g.gradePoint) || g.gradePoint < 0) {
            return { valid: false, message: `Grade "${g.name}" grade point must be a valid non-negative number.` };
        }
    }

    // Check for range overlaps: two ranges [minA, maxA] and [minB, maxB] overlap if Math.max(minA, minB) <= Math.min(maxA, maxB)
    for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
            const a = sorted[i];
            const b = sorted[j];
            const overlapStart = Math.max(a.minMark, b.minMark);
            const overlapEnd = Math.min(a.maxMax || a.maxMark, b.maxMark);

            if (overlapStart <= overlapEnd) {
                return {
                    valid: false,
                    message: `Mark range for Grade "${a.name}" (${a.minMark}-${a.maxMark}) overlaps with Grade "${b.name}" (${b.minMark}-${b.maxMark}). Range overlapping is strictly forbidden.`
                };
            }
        }
    }

    return { valid: true };
}

/**
 * Dynamically computes Grade Name and Grade Points for a given score mark
 * based on the active institute's points configuration.
 */
export function getGradeAndPoints(score, pointsConfig = null, classType = 'individual') {
    if (score === null || score === undefined || score === '' || isNaN(Number(score))) {
        return { grade: '', points: 0 };
    }

    const numScore = Number(score);
    const config = normalizePointsConfig(pointsConfig);
    const gradesList = config.grades;

    const matched = gradesList.find(g => numScore >= g.minMark && numScore <= g.maxMark);
    if (matched) {
        return {
            grade: matched.name,
            points: Number(matched.gradePoint) || 0
        };
    }

    return { grade: '', points: 0 };
}

/**
 * Returns the grade points awarded for a given grade string (e.g. "A+", "A", "PASS")
 * based on the active points configuration.
 */
export function getGradePointsForGrade(gradeName, pointsConfig = null, classType = 'individual') {
    if (!gradeName || typeof gradeName !== 'string') return 0;
    const config = normalizePointsConfig(pointsConfig);
    const cleanGrade = gradeName.trim().toLowerCase();

    const matched = config.grades.find(g => g.name.toLowerCase() === cleanGrade);
    if (matched) {
        return Number(matched.gradePoint) || 0;
    }

    // Fallback for legacy database properties if any
    if (pointsConfig && pointsConfig[classType]) {
        const legacyMap = { 'a+': 'gradeAPlus', 'a': 'gradeA', 'b+': 'gradeBPlus', 'b': 'gradeB', 'c': 'gradeC' };
        const key = legacyMap[cleanGrade];
        if (key && pointsConfig[classType][key] !== undefined) {
            return Number(pointsConfig[classType][key]) || 0;
        }
    }

    return 0;
}

/**
 * Canonical calculation engine for result pipeline.
 */
export function calculateResultData({
    marksData,
    dbJudges,
    judgeIds,
    judgeSubmissionStatus,
    gradeMode = 'auto',
    pointsConfig,
    classType,
    isGroup = false
}) {
    let updatedMarksData = Array.isArray(marksData) ? JSON.parse(JSON.stringify(marksData)) : [];
    
    // 1. Determine if all required judges have submitted
    const requiredJudgesCount = Array.isArray(dbJudges) ? dbJudges.length : 0;
    const submittedJudgesCount = Array.isArray(judgeIds) ? judgeIds.filter(jid => judgeSubmissionStatus && judgeSubmissionStatus[jid] === 'submitted').length : 0;
    const allSubmitted = requiredJudgesCount > 0 && submittedJudgesCount >= requiredJudgesCount;

    const activePointsConfig = normalizePointsConfig(pointsConfig);
    const config = activePointsConfig[classType] || DEFAULT_POINTS[classType] || DEFAULT_POINTS.individual;
    const positionPointsMap = {
        'First': config.first !== undefined ? Number(config.first) : 10,
        'Second': config.second !== undefined ? Number(config.second) : 8,
        'Third': config.third !== undefined ? Number(config.third) : 6,
        'Participation': 0
    };

    // 2. Compute finalMark for each entry
    updatedMarksData.forEach(entry => {
        let sum = 0;
        let count = 0;
        if (Array.isArray(entry.marks)) {
            entry.marks.forEach(m => {
                if (m !== null && m !== undefined && m !== '') {
                    sum += Number(m);
                    count++;
                }
            });
        }
        
        // Reset derived fields to strictly enforce partial states
        entry.finalMark = null;
        entry.rank = null;
        entry.position = '';
        entry.positionPoints = null;
        entry.grade = '';
        entry.gradePoints = null;
        entry.totalPoints = null;

        // Compute finalMark if we have any marks
        if (count > 0) {
            entry.finalMark = Number((sum / requiredJudgesCount).toFixed(2));
        }
    });

    // 3. Compute Ranking if applicable
    const activeEntries = updatedMarksData.filter(e => e.finalMark !== null && e.finalMark > 0);
    computeDenseRanking(activeEntries, e => e.finalMark, 'rank');

    // 4. Map points and grades
    const posMap = { 1: 'First', 2: 'Second', 3: 'Third' };
    
    updatedMarksData.forEach(entry => {
        if (entry.finalMark !== null && entry.finalMark > 0) {
            // Position Points
            const pos = posMap[entry.rank] || '';
            const pp = positionPointsMap[pos] || 0;
            entry.position = pos;
            entry.positionPoints = pp;

            // Grade Points
            const dynamicAuto = getGradeAndPoints(entry.finalMark, activePointsConfig, classType);
            const effectiveGrade = resolveEffectiveGrade({
                automaticGrade: dynamicAuto.grade || '',
                adminManualGrade: entry.adminManualGrade,
                legacyManualGrade: entry.manualGrade,
                manualGrades: entry.manualGrades,
                judgeSubmissionStatus: judgeSubmissionStatus,
                judgeIds: judgeIds,
                pointsConfig: activePointsConfig
            });

            const savedGrade = (gradeMode === 'none') ? '' : effectiveGrade;
            const pointsGrade = (gradeMode === 'none') ? (dynamicAuto.grade || '') : effectiveGrade;
            const gp = pointsGrade ? getGradePointsForGrade(pointsGrade, activePointsConfig, classType) : 0;

            entry.grade = savedGrade;
            entry.gradePoints = gp;
            entry.totalPoints = gp + pp;
        }
    });

    // 5. Build Winners Array
    const activeWinners = updatedMarksData.filter(r => r.finalMark !== null && r.finalMark > 0 && r.rank !== null && r.rank <= 3);
    const updatedWinners = activeWinners.map(r => ({
        studentId: isGroup ? '' : (r.studentId || r.id || ''),
        groupId: isGroup ? (r.groupId || r.id || '') : '',
        studentName: r.studentName || r.groupName || r.name || '',
        teamId: r.teamId || '',
        teamName: r.teamName || '',
        position: r.position || '',
        grade: r.grade || '',
        manualGrade: r.manualGrade || null,
        marks: r.totalPoints || 0,
        remarks: `Average: ${r.finalMark} (Grade Points: ${r.gradePoints} + Position Points: ${r.positionPoints})`
    }));

    return { marksData: updatedMarksData, winners: updatedWinners, allSubmitted };
}

export async function getCachedPointsConfig(instituteId, forceRefresh = false) {
    const instId = instituteId || window.currentInstituteId;
    if (!instId) return normalizePointsConfig(DEFAULT_POINTS);
    const key = `melad_cached_points_${instId}`;
    if (!forceRefresh) {
        if (window.cachedPointsConfig && window.cachedPointsConfig.lastFetched && (Date.now() - window.cachedPointsConfig.lastFetched < 300000)) {
            return window.cachedPointsConfig.data;
        }
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (parsed && parsed.lastFetched && (Date.now() - parsed.lastFetched < 300000)) {
                    const normData = normalizePointsConfig(parsed.data);
                    window.cachedPointsConfig = { data: normData, lastFetched: parsed.lastFetched };
                    return normData;
                }
            }
        } catch (e) {
            console.error("Error loading points cache from localStorage:", e);
        }
    }
    try {
        const snap = await getDoc(doc(db, "institutes", instId, "metadata", "points"));
        const rawData = snap.exists() ? snap.data() : DEFAULT_POINTS;
        const normData = normalizePointsConfig(rawData);
        const cacheObj = { data: normData, lastFetched: Date.now() };
        window.cachedPointsConfig = cacheObj;
        localStorage.setItem(key, JSON.stringify(cacheObj));
        return normData;
    } catch (err) {
        console.warn("Network error loading points config from Firestore, attempting offline cache:", err);
        try {
            const local = localStorage.getItem(key);
            if (local) {
                const parsed = JSON.parse(local);
                if (parsed && parsed.data) {
                    const normData = normalizePointsConfig(parsed.data);
                    window.cachedPointsConfig = { data: normData, lastFetched: Date.now() };
                    return normData;
                }
            }
        } catch (e) {
            console.error("Error reading offline points cache:", e);
        }
        return normalizePointsConfig(DEFAULT_POINTS);
    }
}

export function invalidatePointsConfigCache(instituteId) {
    const instId = instituteId || window.currentInstituteId;
    if (!instId) return;
    window.cachedPointsConfig = null;
    localStorage.removeItem(`melad_cached_points_${instId}`);
}

if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith('melad_cached_points_')) {
            window.cachedPointsConfig = null;
        }
    });
}

export async function recalculateAllResultsPoints(instituteId) {
    if (!instituteId) return 0;

    // 1. Fetch normalized points configuration
    const pointsConfig = await getCachedPointsConfig(instituteId, true);

    // 2. Fetch all programs
    const progsSnap = await getDocs(collection(db, "institutes", instituteId, "programs"));
    const programsMap = new Map(progsSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));

    // 3. Fetch all results
    const resultsSnap = await getDocs(collection(db, "institutes", instituteId, "results"));
    const results = resultsSnap.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }));

    let count = 0;
    let batch = writeBatch(db);
    let batchCount = 0;

    for (let i = 0; i < results.length; i++) {
        const res = results[i];
        const prog = programsMap.get(res.programId);
        if (!prog) continue;

        // Determine program class type using the new centralized resolver
        const classType = resolveProgramScoringType(prog);

        let changed = false;

        const { marksData: newMarksData, winners: newWinners } = calculateResultData({
            marksData: res.marksData,
            dbJudges: res.judges,
            judgeIds: res.judgeIds,
            judgeSubmissionStatus: res.judgeSubmissionStatus,
            gradeMode: res.gradeMode || prog.gradeMode || 'auto',
            pointsConfig: pointsConfig,
            classType: classType,
            isGroup: (classType === 'group' || classType === 'generalGroup')
        });

        if (JSON.stringify(res.marksData) !== JSON.stringify(newMarksData) || JSON.stringify(res.winners) !== JSON.stringify(newWinners)) {
            changed = true;
        }

        if (changed) {
            batch.update(res.ref, {
                marksData: newMarksData,
                winners: newWinners,
                updatedAt: serverTimestamp()
            });
            batchCount++;
            count++;

            if (batchCount === 400) {
                await batch.commit();
                batch = writeBatch(db);
                batchCount = 0;
            }
        }
    }

    if (batchCount > 0) {
        await batch.commit();
    }

    return count;
}

// ─────────────────────────────────────────────
// Student Participation Limits Helpers
// ─────────────────────────────────────────────

export function classifyProgram(program) {
    if (!program) return null;
    const type = (program.programType || program.type || 'individual').toLowerCase();

    // 1. General Program (highest priority)
    if (type === 'general') {
        return 'general';
    }

    // 2. Group Program
    if (type === 'group') {
        return 'group';
    }

    // 3 & 4. Individual Programs
    if (type === 'individual') {
        const location = (program.programLocation || program.location || '').trim().toLowerCase();
        if (location === 'stage') {
            return 'individual_stage';
        } else if (location === 'off stage' || location === 'offstage' || location === 'off-stage') {
            return 'individual_off_stage';
        }
    }
    return null;
}

export function resolveEffectiveParticipationLimits(participationLimits, student) {
    if (!participationLimits || participationLimits.enabled !== true) {
        return {
            stageIndividual: null,
            offStageIndividual: null,
            generalPrograms: null,
            groupPrograms: null
        };
    }

    const defaults = participationLimits.defaults || {};
    const rules = participationLimits.rules || [];

    const resolveField = (fieldName) => {
        // 1. CATEGORY + GENDER RULE
        const catGenderRule = rules.find(r =>
            r.categoryId && r.categoryId === student.categoryId &&
            r.gender && r.gender === student.gender
        );
        if (catGenderRule && catGenderRule[fieldName] !== undefined && catGenderRule[fieldName] !== null && catGenderRule[fieldName] !== '') {
            return catGenderRule[fieldName];
        }

        // 2. CATEGORY-ONLY RULE
        const catOnlyRule = rules.find(r =>
            r.categoryId && r.categoryId === student.categoryId &&
            (!r.gender || r.gender === '')
        );
        if (catOnlyRule && catOnlyRule[fieldName] !== undefined && catOnlyRule[fieldName] !== null && catOnlyRule[fieldName] !== '') {
            return catOnlyRule[fieldName];
        }

        // 3. GENDER-ONLY RULE
        const genderOnlyRule = rules.find(r =>
            (!r.categoryId || r.categoryId === '') &&
            r.gender && r.gender === student.gender
        );
        if (genderOnlyRule && genderOnlyRule[fieldName] !== undefined && genderOnlyRule[fieldName] !== null && genderOnlyRule[fieldName] !== '') {
            return genderOnlyRule[fieldName];
        }

        // 4. GLOBAL DEFAULT RULE
        if (defaults[fieldName] !== undefined && defaults[fieldName] !== null && defaults[fieldName] !== '') {
            return defaults[fieldName];
        }

        // 5. UNLIMITED
        return null;
    };

    return {
        stageIndividual: resolveField('stageIndividual'),
        offStageIndividual: resolveField('offStageIndividual'),
        generalPrograms: resolveField('generalPrograms'),
        groupPrograms: resolveField('groupPrograms')
    };
}

export function checkStudentParticipationEligibility(
    student,
    program,
    participationLimits,
    studentRegistrationsMap, // Maps studentId -> Set of programIds
    allProgramsMap // Maps programId -> program data
) {
    if (!participationLimits || participationLimits.enabled !== true) {
        return { eligible: true };
    }

    const classification = classifyProgram(program);
    if (!classification) {
        return { eligible: true };
    }

    const effectiveLimits = resolveEffectiveParticipationLimits(participationLimits, student);
    let limitField = '';
    let label = '';
    if (classification === 'general') {
        limitField = 'generalPrograms';
        label = 'General';
    } else if (classification === 'group') {
        limitField = 'groupPrograms';
        label = 'Group';
    } else if (classification === 'individual_stage') {
        limitField = 'stageIndividual';
        label = 'Individual Stage';
    } else if (classification === 'individual_off_stage') {
        limitField = 'offStageIndividual';
        label = 'Individual Off Stage';
    }

    const limit = effectiveLimits[limitField];
    if (limit === null || limit === undefined || limit === '') {
        return { eligible: true };
    }

    const limitVal = parseInt(limit, 10);
    if (isNaN(limitVal)) {
        return { eligible: true };
    }

    const regProgramIds = studentRegistrationsMap.get(student.id) || new Set();

    // Already registered in this program is always allowed
    if (regProgramIds.has(program.id)) {
        return { eligible: true, alreadyRegistered: true };
    }

    // Count registrations under same classification
    let count = 0;
    for (const pId of regProgramIds) {
        const p = allProgramsMap.get(pId);
        if (p) {
            const cls = classifyProgram(p);
            if (cls === classification) {
                count++;
            }
        }
    }

    if (count >= limitVal) {
        return {
            eligible: false,
            count,
            limit: limitVal,
            label
        };
    }

    return {
        eligible: true,
        count,
        limit: limitVal,
        label
    };
}

export const GRADE_LEVEL_SCORE = {
    'A+': 5,
    'A': 4,
    'B+': 3,
    'B': 2,
    'C': 1
};
export const SCORE_TO_GRADE = {
    5: 'A+',
    4: 'A',
    3: 'B+',
    2: 'B',
    1: 'C'
};

export function isValidManualGrade(grade, pointsConfig = null) {
    if (!grade || typeof grade !== 'string') return false;
    const clean = grade.trim().toLowerCase();
    const config = normalizePointsConfig(pointsConfig);
    return config.grades.some(g => g.name.toLowerCase() === clean);
}

export function resolveEffectiveGrade({
    automaticGrade,
    adminManualGrade,
    legacyManualGrade,
    manualGrades,
    judgeSubmissionStatus,
    judgeIds,
    pointsConfig = null
}) {
    if (isValidManualGrade(adminManualGrade, pointsConfig)) {
        return adminManualGrade;
    }
    if (isValidManualGrade(legacyManualGrade, pointsConfig)) {
        return legacyManualGrade;
    }
    if (Array.isArray(manualGrades) && manualGrades.length > 0) {
        const validJudgeGrades = [];
        manualGrades.forEach((g, idx) => {
            if (isValidManualGrade(g, pointsConfig)) {
                let isSubmitted = true;
                if (Array.isArray(judgeIds) && judgeIds[idx]) {
                    const jid = judgeIds[idx];
                    const status = judgeSubmissionStatus ? judgeSubmissionStatus[jid] : null;
                    isSubmitted = (status === 'submitted' || status === true);
                }
                if (isSubmitted) {
                    validJudgeGrades.push(g);
                }
            }
        });
        if (validJudgeGrades.length > 0) {
            return aggregateManualGrades(validJudgeGrades, pointsConfig);
        }
    }
    return automaticGrade || '';
}

export function aggregateManualGrades(grades, pointsConfig = null) {
    if (!Array.isArray(grades) || grades.length === 0) return '';
    const pointsList = grades
        .map(g => getGradePointsForGrade(g, pointsConfig))
        .filter(p => p !== undefined && p !== null && !isNaN(p));
    if (pointsList.length === 0) return grades[0] || '';
    const avgPoint = pointsList.reduce((sum, val) => sum + val, 0) / pointsList.length;

    const config = normalizePointsConfig(pointsConfig);
    const gradesList = config.grades;

    let closest = gradesList[0];
    let minDiff = Infinity;
    for (const g of gradesList) {
        const diff = Math.abs(Number(g.gradePoint) - avgPoint);
        if (diff < minDiff) {
            minDiff = diff;
            closest = g;
        }
    }
    return closest ? closest.name : '';
}

export async function syncTeamNameGlobally(instituteId, teamId, newTeamName, newDescription) {
    if (!instituteId || !teamId || newTeamName === undefined) return;

    let batch = writeBatch(db);
    let operationCount = 0;

    const commitBatchIfNeeded = async () => {
        if (operationCount >= 450) {
            await batch.commit();
            batch = writeBatch(db);
            operationCount = 0;
        }
    };

    function deepUpdateTeamName(obj) {
        let changed = false;
        function traverse(node) {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) {
                for (let i = 0; i < node.length; i++) {
                    traverse(node[i]);
                }
            } else {
                if (node.teamId !== undefined && String(node.teamId) === String(teamId) && typeof node.teamName === 'string' && node.teamName !== newTeamName) {
                    node.teamName = newTeamName;
                    changed = true;
                }
                for (const key of Object.keys(node)) {
                    traverse(node[key]);
                }
            }
        }
        traverse(obj);
        return changed;
    }

    try {
        // 1. Update Students (Targeted Query)
        // Note: Firestore 'in' requires 10 or fewer items.
        const qStudents = query(
            collection(db, "institutes", instituteId, "students"),
            where("teamId", "in", [teamId, Number(teamId), String(teamId)])
        );
        const stuSnap = await getDocs(qStudents);
        for (const stuDoc of stuSnap.docs) {
            const data = stuDoc.data();
            if (deepUpdateTeamName(data)) {
                batch.update(stuDoc.ref, data);
                operationCount++;
                await commitBatchIfNeeded();
            }
        }

        // 2. Fetch Programs & Results
        const progSnap = await getDocs(collection(db, "institutes", instituteId, "programs"));
        const programDocs = progSnap.docs;

        for (const progDoc of programDocs) {
            const data = progDoc.data();
            if (deepUpdateTeamName(data)) {
                batch.update(progDoc.ref, data);
                operationCount++;
                await commitBatchIfNeeded();
            }
        }

        const resSnap = await getDocs(collection(db, "institutes", instituteId, "results"));
        for (const resDoc of resSnap.docs) {
            const data = resDoc.data();
            if (deepUpdateTeamName(data)) {
                batch.update(resDoc.ref, data);
                operationCount++;
                await commitBatchIfNeeded();
            }
        }

        // 3. Update Participants (Parallel Fetch)
        const participantPromises = programDocs.map(progDoc =>
            getDocs(collection(db, "institutes", instituteId, "programs", progDoc.id, "participants"))
        );
        const participantSnaps = await Promise.all(participantPromises);

        for (const partSnap of participantSnaps) {
            for (const pDoc of partSnap.docs) {
                const pData = pDoc.data();
                if (deepUpdateTeamName(pData)) {
                    batch.update(pDoc.ref, pData);
                    operationCount++;
                    await commitBatchIfNeeded();
                }
            }
        }

        // Commit remainder
        if (operationCount > 0) {
            await batch.commit();
        }

        // 5. Invalidate cached team maps and dependent caches
        invalidateTeamsCache(instituteId);
        localStorage.removeItem(`publicResultsHubData_${instituteId}`);
        localStorage.removeItem(`topScorersData_${instituteId}`);
        localStorage.removeItem(`programsCache_${instituteId}`);

        // 6. Force dashboard metadata refresh
        await updateDashboardMetadata(instituteId);

    } catch (err) {
        console.error("Failed to sync global team name:", err);
        throw err;
    }
}

// ─────────────────────────────────────────────
// BULK BATCH WRITER, PUBLIC DIRECTORY SYNC & AUDIT LOGGER
// ─────────────────────────────────────────────
export async function commitWriteBatches(ops = []) {
    const chunks = chunkOperations(ops, 400);
    let committed = 0;
    for (const chunk of chunks) {
        const batch = writeBatch(db);
        for (const op of chunk) {
            if (!op || !op.ref) continue;
            if (op.type === 'set') {
                batch.set(op.ref, op.data, op.options || {});
            } else if (op.type === 'update') {
                batch.update(op.ref, op.data);
            } else if (op.type === 'delete') {
                batch.delete(op.ref);
            }
            committed++;
        }
        await batch.commit();
    }
    return committed;
}

export async function syncPublicFestEntry(instituteId, instData = {}, eventConfig = null, dashboardMeta = null) {
    if (!instituteId) return null;
    const slug = slugifyFestName(
        instData?.publicSlug || eventConfig?.publicSlug || instituteId,
        slugifyFestName(instituteId, 'fest')
    );
    const pubRef = doc(db, "publicFests", slug);
    const existingSnap = await getDoc(pubRef).catch(() => null);

    const rawStatus = String(instData?.status || 'active').toLowerCase();
    const safeStatus = (rawStatus === 'inactive' || rawStatus === 'deactivated') ? rawStatus : 'active';
    const name = String(instData?.instituteName || instData?.name || eventConfig?.madrasaName || instituteId).trim().slice(0, 140);
    const festivalTitle = String(eventConfig?.eventName || instData?.festivalTitle || name).trim().slice(0, 140);
    const academicYear = String(eventConfig?.academicYear || instData?.academicYear || new Date().getFullYear()).trim().slice(0, 40);
    const tagline = String(eventConfig?.eventTagline || instData?.tagline || '').trim().slice(0, 200);
    const location = String(eventConfig?.eventLocation || eventConfig?.madrasaLocation || instData?.location || '').trim().slice(0, 140);
    const instituteType = String(instData?.instituteType || instData?.type || 'Festival').trim().slice(0, 60);
    const publishedCount = Number(dashboardMeta?.publicPublishedResultsCount ?? dashboardMeta?.publishedResultsCount ?? existingSnap?.data()?.publishedCount ?? 0) || 0;
    const programsCount = Number(dashboardMeta?.programsCount ?? existingSnap?.data()?.programsCount ?? 0) || 0;

    if (existingSnap && existingSnap.exists()) {
        await setDoc(pubRef, {
            slug,
            instituteId,
            name,
            festivalTitle,
            academicYear,
            tagline,
            location,
            instituteType,
            status: safeStatus,
            publishedCount,
            programsCount,
            updatedAt: serverTimestamp()
        }, { merge: true });
    } else {
        await setDoc(pubRef, {
            slug,
            instituteId,
            name,
            festivalTitle,
            academicYear,
            tagline,
            location,
            instituteType,
            status: safeStatus,
            publishedCount,
            programsCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
    }
    return slug;
}

export async function logAuditEvent(instituteId, action, targetType = '', details = {}) {
    if (!instituteId || !action) return null;
    try {
        const user = auth.currentUser;
        if (!user) return null;
        const payload = {
            actorUid: user.uid,
            actorEmail: String(user.email || '').slice(0, 160),
            actorName: String(user.displayName || user.email || 'Staff').slice(0, 120),
            action: String(action).slice(0, 80),
            targetType: String(targetType || '').slice(0, 60),
            details: details && typeof details === 'object' ? details : {},
            createdAt: serverTimestamp()
        };
        const ref = await addDoc(collection(db, "institutes", instituteId, "auditLogs"), payload);
        return ref.id;
    } catch (_) {
        return null;
    }
}

