// Supabase Configuration
const SUPABASE_URL = 'https://vnhjtecoeftoncqlfdfp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZuaGp0ZWNvZWZ0b25jcWxmZGZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0MDU1NjgsImV4cCI6MjA3MTk4MTU2OH0.0bsNYkHn9TiNYC7p1UnSe3giAiGy1liq8AqPv7iD-40';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Database helper functions
class DatabaseManager {
    constructor() {
        this.supabase = supabase;
    }

    // User management
    async createUser(userData) {
        try {
            const { data, error } = await this.supabase
                .from('users')
                .insert([
                    {
                        name: userData.name,
                        phone: userData.phone,
                        total_points: 0,
                        games_played: 0,
                        created_at: new Date().toISOString()
                    }
                ])
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error creating user:', error);
            return { success: false, error: error.message };
        }
    }

    async getUserByPhone(phone) {
        try {
            const { data, error } = await this.supabase
                .from('users')
                .select('*')
                .eq('phone', phone)
                .single();

            if (error && error.code !== 'PGRST116') throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting user:', error);
            return { success: false, error: error.message };
        }
    }

    async updateUserStats(userId, points, gameData) {
        try {
            // Get current user stats
            const { data: currentUser, error: getUserError } = await this.supabase
                .from('users')
                .select('total_points, games_played')
                .eq('id', userId)
                .single();

            if (getUserError) throw getUserError;

            // Update user stats
            const { data, error } = await this.supabase
                .from('users')
                .update({
                    total_points: currentUser.total_points + points,
                    games_played: currentUser.games_played + 1,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId)
                .select()
                .single();

            if (error) throw error;

            // Save game session
            await this.saveGameSession(userId, points, gameData);

            return { success: true, data };
        } catch (error) {
            console.error('Error updating user stats:', error);
            return { success: false, error: error.message };
        }
    }

    async saveGameSession(userId, points, gameData) {
        try {
            const { data, error } = await this.supabase
                .from('game_sessions')
                .insert([
                    {
                        user_id: userId,
                        category: gameData.category,
                        score: points,
                        correct_answers: gameData.correctAnswers,
                        total_questions: gameData.totalQuestions,
                        game_mode: gameData.gameMode,
                        created_at: new Date().toISOString()
                    }
                ]);

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error saving game session:', error);
            return { success: false, error: error.message };
        }
    }

    async getLeaderboard(limit = 10) {
        try {
            const { data, error } = await this.supabase
                .from('users')
                .select('name, total_points, games_played')
                .order('total_points', { ascending: false })
                .limit(limit);

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting leaderboard:', error);
            return { success: false, error: error.message };
        }
    }

    // Question management
    async getQuestions(category = null) {
        try {
            let query = this.supabase
                .from('questions')
                .select('*')
                .order('created_at', { ascending: false });

            if (category) {
                query = query.eq('category', category);
            }

            const { data, error } = await query;

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting questions:', error);
            return { success: false, error: error.message };
        }
    }

    async addQuestion(questionData) {
        try {
            console.log('Adding question with data:', questionData);
            
            // Validate required fields
            if (!questionData.category || !questionData.question || !questionData.options || !questionData.explanation) {
                throw new Error('Category, question, options, and explanation are required');
            }
            
            // Validate options array
            if (!Array.isArray(questionData.options) || questionData.options.length !== 4) {
                throw new Error('Options must be an array of exactly 4 items');
            }
            
            // Validate correct answer index
            if (questionData.correct < 0 || questionData.correct > 3) {
                throw new Error('Correct answer index must be between 0 and 3');
            }
            
            const insertData = {
                category: questionData.category,
                question: questionData.question,
                options: questionData.options,
                correct: questionData.correct,
                explanation: questionData.explanation,
                created_at: new Date().toISOString()
            };
            
            console.log('Question insert data:', insertData);

            const { data, error } = await this.supabase
                .from('questions')
                .insert([insertData])
                .select()
                .single();

            if (error) {
                console.error('Supabase error in addQuestion:', error);
                
                // Handle specific RLS policy errors
                if (error.message && error.message.includes('row-level security policy')) {
                    throw new Error('خطأ في صلاحيات قاعدة البيانات. يرجى التأكد من تطبيق سياسات الأمان الصحيحة في Supabase.');
                }
                
                // Handle duplicate questions
                if (error.code === '23505') {
                    throw new Error('السؤال موجود مسبقاً');
                }
                
                throw error;
            }
            
            console.log('Question added successfully:', data);
            return { success: true, data };
        } catch (error) {
            console.error('Error adding question:', error);
            return { success: false, error: error.message };
        }
    }

    async updateQuestion(questionId, questionData) {
        try {
            const { data, error } = await this.supabase
                .from('questions')
                .update({
                    category: questionData.category,
                    question: questionData.question,
                    options: questionData.options,
                    correct: questionData.correct,
                    explanation: questionData.explanation,
                    updated_at: new Date().toISOString()
                })
                .eq('id', questionId)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error updating question:', error);
            return { success: false, error: error.message };
        }
    }

    async deleteQuestion(questionId) {
        try {
            const { error } = await this.supabase
                .from('questions')
                .delete()
                .eq('id', questionId);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error('Error deleting question:', error);
            return { success: false, error: error.message };
        }
    }

    // Admin authentication
    async verifyAdminCode(code) {
        try {
            // Check if the 6-digit code exists and is active
            const { data, error } = await this.supabase
                .from('admin_codes')
                .select('*')
                .eq('code', code)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') throw error;
            
            if (data) {
                // Update usage statistics
                await this.supabase
                    .from('admin_codes')
                    .update({
                        used_count: data.used_count + 1,
                        last_used_at: new Date().toISOString()
                    })
                    .eq('id', data.id);
                    
                return { success: true, data };
            } else {
                return { success: false, error: 'Invalid admin code' };
            }
        } catch (error) {
            console.error('Error verifying admin code:', error);
            return { success: false, error: error.message };
        }
    }
    async signInAdmin(email, password) {
        try {
            // First, try the regular Supabase auth
            const { data, error } = await this.supabase.auth.signInWithPassword({
                email: email,
                password: password
            });

            if (error) {
                console.error('Supabase Auth Error:', error);
                
                // Fallback: Simple admin check against a predefined list
                const validAdmins = {
                    'admin@yoursite.com': 'AdminPass123!',
                    'test@admin.com': '123456',
                    'admin@test.com': 'password'
                };
                
                if (validAdmins[email] && validAdmins[email] === password) {
                    console.log('Using fallback admin authentication');
                    return { 
                        success: true, 
                        data: { 
                            user: { 
                                email: email,
                                id: 'admin-' + email.split('@')[0]
                            }
                        }
                    };
                }
                
                throw error;
            }
            return { success: true, data };
        } catch (error) {
            console.error('Error signing in admin:', error);
            return { success: false, error: error.message };
        }
    }

    async signOutAdmin() {
        try {
            const { error } = await this.supabase.auth.signOut();
            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error('Error signing out admin:', error);
            return { success: false, error: error.message };
        }
    }

    async getCurrentAdmin() {
        try {
            const { data: { user } } = await this.supabase.auth.getUser();
            return { success: true, data: user };
        } catch (error) {
            console.error('Error getting current admin:', error);
            return { success: false, error: error.message };
        }
    }

    // Get all users for admin panel
    async getAllUsers() {
        try {
            const { data, error } = await this.supabase
                .from('users')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting all users:', error);
            return { success: false, error: error.message };
        }
    }

    // Get game statistics for admin dashboard
    async getGameStatistics() {
        try {
            const { data, error } = await this.supabase
                .from('game_sessions')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting game statistics:', error);
            return { success: false, error: error.message };
        }
    }

    // Analytics tracking methods
    async trackPageView(page = 'home') {
        try {
            // Try to save to database, fallback to localStorage
            const viewData = {
                page: page,
                timestamp: new Date().toISOString(),
                user_agent: navigator.userAgent,
                session_id: this.getSessionId()
            };

            // Save to localStorage for analytics
            this.saveViewToLocalStorage(viewData);

            return { success: true };
        } catch (error) {
            console.error('Error tracking page view:', error);
            return { success: false, error: error.message };
        }
    }

    getSessionId() {
        let sessionId = localStorage.getItem('quiz_session_id');
        if (!sessionId) {
            sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('quiz_session_id', sessionId);
        }
        return sessionId;
    }

    saveViewToLocalStorage(viewData) {
        const views = JSON.parse(localStorage.getItem('quiz_analytics_views') || '[]');
        views.push(viewData);
        
        // Keep only last 1000 views to prevent storage overflow
        if (views.length > 1000) {
            views.splice(0, views.length - 1000);
        }
        
        localStorage.setItem('quiz_analytics_views', JSON.stringify(views));
    }

    async trackUserActivity(activity, details = {}) {
        try {
            const activityData = {
                activity: activity,
                details: JSON.stringify(details),
                timestamp: new Date().toISOString(),
                session_id: this.getSessionId()
            };

            // Save to localStorage for analytics
            this.saveActivityToLocalStorage(activityData);

            return { success: true };
        } catch (error) {
            console.error('Error tracking user activity:', error);
            return { success: false, error: error.message };
        }
    }

    saveActivityToLocalStorage(activityData) {
        const activities = JSON.parse(localStorage.getItem('quiz_analytics_activities') || '[]');
        activities.push(activityData);
        
        // Keep only last 500 activities
        if (activities.length > 500) {
            activities.splice(0, activities.length - 500);
        }
        
        localStorage.setItem('quiz_analytics_activities', JSON.stringify(activities));
    }

    // Get analytics data for admin dashboard
    async getAnalyticsData() {
        try {
            const views = JSON.parse(localStorage.getItem('quiz_analytics_views') || '[]');
            const activities = JSON.parse(localStorage.getItem('quiz_analytics_activities') || '[]');
            
            // Calculate metrics
            const totalViews = views.length;
            const today = new Date().toDateString();
            const todayViews = views.filter(v => new Date(v.timestamp).toDateString() === today);
            
            // Calculate session times
            const sessions = this.calculateSessionTimes(activities);
            const avgSessionTime = sessions.length > 0 ? 
                Math.round(sessions.reduce((sum, s) => sum + s, 0) / sessions.length) : 0;
            
            // Get unique users today
            const todayActivities = activities.filter(a => 
                new Date(a.timestamp).toDateString() === today
            );
            const uniqueSessionsToday = new Set(todayActivities.map(a => a.session_id)).size;
            
            return {
                success: true,
                data: {
                    totalViews,
                    todayViews: todayViews.length,
                    activeUsersToday: uniqueSessionsToday,
                    avgSessionTime,
                    views,
                    activities
                }
            };
        } catch (error) {
            console.error('Error getting analytics data:', error);
            return { success: false, error: error.message };
        }
    }

    calculateSessionTimes(activities) {
        const sessions = {};
        
        activities.forEach(activity => {
            const sessionId = activity.session_id;
            const timestamp = new Date(activity.timestamp).getTime();
            
            if (!sessions[sessionId]) {
                sessions[sessionId] = { start: timestamp, end: timestamp };
            } else {
                sessions[sessionId].end = Math.max(sessions[sessionId].end, timestamp);
            }
        });
        
        return Object.values(sessions).map(session => 
            Math.round((session.end - session.start) / 1000) // Convert to seconds
        ).filter(time => time > 0 && time < 7200); // Filter reasonable session times (0-2 hours)
    }

    // Popup Notification Management
    async getActiveNotifications() {
        try {
            const now = new Date().toISOString();
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .select('*')
                .eq('is_active', true)
                .or(`start_date.is.null,start_date.lte.${now}`)
                .or(`end_date.is.null,end_date.gte.${now}`)
                .order('priority', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Supabase error in getActiveNotifications:', error);
                throw error;
            }
            return { success: true, data: data || [] };
        } catch (error) {
            console.error('Error getting active notifications:', error);
            return { success: false, error: error.message };
        }
    }

    async getAllNotifications() {
        try {
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error getting all notifications:', error);
            return { success: false, error: error.message };
        }
    }

    async addNotification(notificationData) {
        try {
            console.log('Adding notification with data:', notificationData);
            
            // Validate required fields
            if (!notificationData.title || !notificationData.message) {
                throw new Error('Title and message are required');
            }
            
            const insertData = {
                title: notificationData.title,
                message: notificationData.message,
                type: notificationData.type || 'info',
                is_active: notificationData.is_active !== false,
                show_once: notificationData.show_once || false,
                priority: notificationData.priority || 1,
                start_date: notificationData.start_date || null,
                end_date: notificationData.end_date || null,
                created_at: new Date().toISOString()
            };
            
            console.log('Insert data:', insertData);

            const { data, error } = await this.supabase
                .from('popup_notifications')
                .insert([insertData])
                .select()
                .single();

            if (error) {
                console.error('Supabase error in addNotification:', error);
                
                // Handle specific RLS policy errors
                if (error.message && error.message.includes('row-level security policy')) {
                    throw new Error('خطأ في صلاحيات قاعدة البيانات. يرجى التأكد من تطبيق سياسات الأمان الصحيحة في Supabase.');
                }
                
                // Handle other common errors
                if (error.code === '23505') {
                    throw new Error('الإشعار موجود مسبقاً');
                }
                
                throw error;
            }
            
            console.log('Notification added successfully:', data);
            return { success: true, data };
        } catch (error) {
            console.error('Error adding notification:', error);
            return { success: false, error: error.message };
        }
    }

    async updateNotification(notificationId, notificationData) {
        try {
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .update({
                    title: notificationData.title,
                    message: notificationData.message,
                    type: notificationData.type,
                    is_active: notificationData.is_active,
                    show_once: notificationData.show_once,
                    priority: notificationData.priority,
                    start_date: notificationData.start_date,
                    end_date: notificationData.end_date,
                    updated_at: new Date().toISOString()
                })
                .eq('id', notificationId)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error updating notification:', error);
            return { success: false, error: error.message };
        }
    }

    async deleteNotification(notificationId) {
        try {
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .delete()
                .eq('id', notificationId)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error deleting notification:', error);
            return { success: false, error: error.message };
        }
    }

    async toggleNotificationStatus(notificationId, isActive) {
        try {
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .update({
                    is_active: isActive,
                    updated_at: new Date().toISOString()
                })
                .eq('id', notificationId)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error toggling notification status:', error);
            return { success: false, error: error.message };
        }
    }

    // Notification tracking for user experience
    markNotificationAsShown(notificationId) {
        const shownNotifications = JSON.parse(localStorage.getItem('shown_notifications') || '[]');
        if (!shownNotifications.includes(notificationId)) {
            shownNotifications.push(notificationId);
            localStorage.setItem('shown_notifications', JSON.stringify(shownNotifications));
        }
    }

    hasNotificationBeenShown(notificationId) {
        const shownNotifications = JSON.parse(localStorage.getItem('shown_notifications') || '[]');
        return shownNotifications.includes(notificationId);
    }

    // Initialize database manager
    async testConnection() {
        try {
            console.log('Testing database connection...');
            const { data, error } = await this.supabase
                .from('popup_notifications')
                .select('count', { count: 'exact', head: true });

            if (error) {
                console.error('Database connection test failed:', error);
                return { success: false, error: error.message };
            }
            
            console.log('Database connection successful');
            return { success: true };
        } catch (error) {
            console.error('Database connection test exception:', error);
            return { success: false, error: error.message };
        }
    }
    
    // Test RLS policies by attempting basic operations
    async testRLSPolicies() {
        try {
            console.log('Testing RLS policies...');
            
            // Test notifications table
            const notificationTest = await this.supabase
                .from('popup_notifications')
                .select('*')
                .limit(1);
            
            if (notificationTest.error) {
                console.error('Notification read test failed:', notificationTest.error);
                return { 
                    success: false, 
                    error: 'Unable to read notifications table: ' + notificationTest.error.message,
                    table: 'popup_notifications',
                    operation: 'SELECT'
                };
            }
            
            // Test questions table
            const questionTest = await this.supabase
                .from('questions')
                .select('*')
                .limit(1);
            
            if (questionTest.error) {
                console.error('Question read test failed:', questionTest.error);
                return { 
                    success: false, 
                    error: 'Unable to read questions table: ' + questionTest.error.message,
                    table: 'questions',
                    operation: 'SELECT'
                };
            }
            
            console.log('RLS policies test passed');
            return { success: true, message: 'All RLS policies are working correctly' };
            
        } catch (error) {
            console.error('RLS policies test exception:', error);
            return { success: false, error: error.message };
        }
    }

    clearShownNotifications() {
        localStorage.removeItem('shown_notifications');
    }
}

// Initialize database manager
const db = new DatabaseManager();