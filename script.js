// Islamic Quiz Game Logic with Supabase Integration
class IslamicQuizGame {
    constructor() {
        this.currentScreen = 'registration';
        this.gameMode = null; // 'single' or 'multiplayer'
        this.selectedCategory = null;
        this.currentQuestions = [];
        this.currentQuestionIndex = 0;
        this.gameSession = {
            player1: { score: 0, answers: [] },
            player2: { score: 0, answers: [] },
            currentPlayer: 1
        };
        this.timer = null;
        this.timeLeft = 30;
        this.gameSettings = {
            questionsPerGame: 10,
            timePerQuestion: 30
        };
        this.currentUser = null;
        this.isAdmin = false;
        this.questionsFromDB = {};
        this.titleClickCount = 0;
        this.titleClickTimer = null;
        
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.loadQuestionsFromDB();
        
        // Track page view
        await db.trackPageView('home');
        
        // Setup notification system
        this.setupNotificationSystem();
        
        // Check for automatic login
        await this.checkAutoLogin();
    }

    // Check for automatic login
    async checkAutoLogin() {
        try {
            // Check if user data is stored locally
            const storedUser = localStorage.getItem('islamic_quiz_user');
            
            if (storedUser) {
                const userData = JSON.parse(storedUser);
                
                // Verify user still exists in database
                const userCheck = await db.getUserByPhone(userData.phone);
                
                if (userCheck.success && userCheck.data) {
                    // User exists, auto-login
                    this.currentUser = userCheck.data;
                    this.showWelcomeMessage(`مرحباً بعودتك ${this.currentUser.name}!`);
                    
                    // Update user info display
                    this.updateUserInfoDisplay();
                    
                    // Load leaderboard
                    await this.loadLeaderboard();
                    
                    // Go directly to home screen
                    this.showScreen('home');
                    return;
                }
            }
            
            // No stored user or user doesn't exist, show registration
            this.showScreen('registration');
            
        } catch (error) {
            console.error('Error during auto-login check:', error);
            // Fallback to registration screen
            this.showScreen('registration');
        }
    }

    // Notification System Setup
    async setupNotificationSystem() {
        try {
            // Setup notification bell click handler
            const notificationBell = document.getElementById('notification-bell');
            if (notificationBell) {
                notificationBell.addEventListener('click', () => {
                    this.showNotifications();
                });
            }

            // Setup popup notification event handlers
            const popupClose = document.getElementById('popup-close');
            const popupDismiss = document.getElementById('popup-dismiss');
            const popupOverlay = document.getElementById('popup-overlay');
            
            if (popupClose) {
                popupClose.addEventListener('click', () => {
                    this.closePopupNotification();
                });
            }
            
            if (popupDismiss) {
                popupDismiss.addEventListener('click', () => {
                    this.dismissPopupNotification();
                });
            }
            
            if (popupOverlay) {
                popupOverlay.addEventListener('click', (e) => {
                    if (e.target.id === 'popup-overlay') {
                        this.closePopupNotification();
                    }
                });
            }

            // Load and display notifications
            await this.loadNotifications();
        } catch (error) {
            console.error('Error setting up notification system:', error);
        }
    }

    async loadNotifications() {
        try {
            console.log('Loading notifications...');
            const result = await db.getActiveNotifications();
            console.log('Notifications result:', result);
            
            if (result.success && result.data && result.data.length > 0) {
                console.log('Found', result.data.length, 'active notifications');
                this.updateNotificationBadge(result.data.length);
                this.checkForPopupNotifications(result.data);
            } else {
                console.log('No active notifications found');
                this.updateNotificationBadge(0);
            }
        } catch (error) {
            console.error('Error loading notifications:', error);
            this.updateNotificationBadge(0);
        }
    }

    updateNotificationBadge(count) {
        const badge = document.getElementById('notification-badge');
        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    checkForPopupNotifications(notifications) {
        // Find the highest priority notification that hasn't been shown
        const unshownNotifications = notifications.filter(notification => {
            if (notification.show_once && db.hasNotificationBeenShown(notification.id)) {
                return false;
            }
            return true;
        });

        if (unshownNotifications.length > 0) {
            // Show the highest priority notification
            const topNotification = unshownNotifications[0];
            this.displayPopupNotification(topNotification);
        }
    }

    displayPopupNotification(notification) {
        // Set notification content
        document.getElementById('popup-title').textContent = notification.title;
        document.getElementById('popup-message').textContent = notification.message;
        
        // Set icon based on notification type
        const iconMap = {
            'info': '💡',
            'success': '✅',
            'warning': '⚠️',
            'announcement': '📢',
            'contest': '🏆',
            'update': '🔄'
        };
        
        document.getElementById('popup-icon').textContent = iconMap[notification.type] || '📢';
        
        // Show/hide dismiss button based on show_once flag
        const dismissBtn = document.getElementById('popup-dismiss');
        if (notification.show_once) {
            dismissBtn.classList.remove('hidden');
            dismissBtn.onclick = () => this.dismissPopupNotification(notification.id);
        } else {
            dismissBtn.classList.add('hidden');
        }
        
        // Store current notification for dismissal
        this.currentPopupNotification = notification;
        
        // Show the popup
        document.getElementById('popup-overlay').classList.remove('hidden');
        document.getElementById('popup-notification').classList.remove('scale-95');
        document.getElementById('popup-notification').classList.add('scale-100');
    }

    closePopupNotification() {
        document.getElementById('popup-notification').classList.remove('scale-100');
        document.getElementById('popup-notification').classList.add('scale-95');
        
        setTimeout(() => {
            document.getElementById('popup-overlay').classList.add('hidden');
        }, 150);
        
        this.currentPopupNotification = null;
    }

    dismissPopupNotification(notificationId = null) {
        const id = notificationId || (this.currentPopupNotification ? this.currentPopupNotification.id : null);
        
        if (id) {
            db.markNotificationAsShown(id);
        }
        
        this.closePopupNotification();
        
        // Reload notifications to update badge
        setTimeout(() => {
            this.loadNotifications();
        }, 200);
    }

    async showNotifications() {
        try {
            const result = await db.getActiveNotifications();
            if (result.success) {
                this.displayNotificationsList(result.data);
            }
        } catch (error) {
            console.error('Error showing notifications:', error);
        }
    }

    displayNotificationsList(notifications) {
        // Create a temporary popup to show all notifications
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 bg-black bg-opacity-50 z-50';
        overlay.innerHTML = `
            <div class="flex items-center justify-center min-h-screen p-4">
                <div class="bg-white rounded-2xl p-6 max-w-2xl w-full mx-4 shadow-2xl max-h-96 overflow-y-auto">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="text-xl font-bold text-gray-800">الإشعارات</h3>
                        <button class="text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
                    </div>
                    <div class="space-y-4">
                        ${notifications.length === 0 ? 
                            '<p class="text-gray-500 text-center">لا توجد إشعارات حالياً</p>' :
                            notifications.map(notification => `
                                <div class="p-4 border rounded-lg ${
                                    notification.type === 'warning' ? 'border-yellow-300 bg-yellow-50' :
                                    notification.type === 'success' ? 'border-green-300 bg-green-50' :
                                    notification.type === 'contest' ? 'border-purple-300 bg-purple-50' :
                                    'border-blue-300 bg-blue-50'
                                }">
                                    <h4 class="font-bold text-gray-800 mb-2">${notification.title}</h4>
                                    <p class="text-gray-600 text-sm">${notification.message}</p>
                                    <div class="text-xs text-gray-400 mt-2">
                                        ${new Date(notification.created_at).toLocaleDateString('ar-SA')}
                                    </div>
                                </div>
                            `).join('')
                        }
                    </div>
                </div>
            </div>
        `;
        
        overlay.querySelector('button').addEventListener('click', () => {
            document.body.removeChild(overlay);
        });
        
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                document.body.removeChild(overlay);
            }
        });
        
        document.body.appendChild(overlay);
    }

    async loadQuestionsFromDB() {
        try {
            const result = await db.getQuestions();
            if (result.success && result.data.length > 0) {
                // Group questions by category
                this.questionsFromDB = {};
                result.data.forEach(q => {
                    if (!this.questionsFromDB[q.category]) {
                        this.questionsFromDB[q.category] = [];
                    }
                    
                    // Handle options - they might be JSON string or array
                    let optionsArray = q.options;
                    if (typeof optionsArray === 'string') {
                        try {
                            optionsArray = JSON.parse(optionsArray);
                        } catch (e) {
                            console.error('Error parsing options for question:', q.question, e);
                            optionsArray = [];
                        }
                    }
                    
                    // Ensure we have a valid options array
                    if (!Array.isArray(optionsArray) || optionsArray.length !== 4) {
                        console.error('Invalid options for question:', q.question, 'Options:', optionsArray);
                        return; // Skip this question
                    }
                    
                    this.questionsFromDB[q.category].push({
                        question: q.question,
                        options: optionsArray, // Now guaranteed to be an array
                        correct: q.correct,
                        explanation: q.explanation
                    });
                });
                console.log('Questions loaded from database:', this.questionsFromDB);
            } else {
                console.log('Using fallback questions from JSON');
            }
        } catch (error) {
            console.error('Error loading questions from DB:', error);
        }
    }

    setupEventListeners() {
        // User registration
        document.getElementById('registration-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.registerUser();
        });

        // Hidden admin panel access (click title 5 times)
        document.getElementById('site-title').addEventListener('click', () => {
            this.titleClickCount++;
            
            // Reset click count after 3 seconds of inactivity
            if (this.titleClickTimer) {
                clearTimeout(this.titleClickTimer);
            }
            
            this.titleClickTimer = setTimeout(() => {
                this.titleClickCount = 0;
            }, 3000);
            
            // Show admin panel after 5 clicks
            if (this.titleClickCount >= 5) {
                this.titleClickCount = 0;
                this.showScreen('admin');
                // Show a subtle indication that admin mode was accessed
                const toast = document.createElement('div');
                toast.className = 'fixed top-4 left-4 bg-blue-500 text-white px-4 py-2 rounded-lg shadow-lg z-50 text-sm';
                toast.textContent = 'تم الوصول للوحة التحكم';
                document.body.appendChild(toast);
                
                setTimeout(() => {
                    if (document.body.contains(toast)) {
                        document.body.removeChild(toast);
                    }
                }, 2000);
            }
        });

        document.getElementById('back-to-home-admin').addEventListener('click', () => {
            this.showScreen('home');
        });

        // Admin login
        document.getElementById('admin-login-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.loginAdmin();
        });
        
        // Auto-format admin code input
        document.getElementById('admin-code').addEventListener('input', (e) => {
            // Only allow digits
            e.target.value = e.target.value.replace(/\D/g, '');
            
            // Auto-submit when 6 digits are entered
            if (e.target.value.length === 6) {
                setTimeout(() => {
                    this.loginAdmin();
                }, 100);
            }
        });

        // Question management
        document.getElementById('filter-category').addEventListener('change', (e) => {
            this.filterQuestions(e.target.value);
        });
        
        // Import questions from questions.js
        document.getElementById('import-questions-btn').addEventListener('click', () => {
            this.importAllQuestionsFromJS();
        });

        // Statistics refresh
        document.getElementById('refresh-stats').addEventListener('click', () => {
            this.loadStatistics();
        });

        // Game mode selection
        document.getElementById('single-player-btn').addEventListener('click', () => {
            this.selectGameMode('single');
        });

        document.getElementById('multiplayer-btn').addEventListener('click', () => {
            this.selectGameMode('multiplayer');
        });

        // Category selection
        document.querySelectorAll('.category-card').forEach(card => {
            card.addEventListener('click', (e) => {
                // Get the category from the data attribute
                const category = e.currentTarget.dataset.category;
                console.log('Category clicked:', category); // Debug log
                if (category) {
                    this.selectCategory(category);
                } else {
                    console.error('No category found for clicked element');
                }
            });
        });

        // Game controls
        document.getElementById('back-to-home').addEventListener('click', () => {
            this.endGame();
            this.showScreen('home');
        });

        // Results screen actions
        document.getElementById('play-again-btn').addEventListener('click', () => {
            this.startGame();
        });

        document.getElementById('change-category-btn').addEventListener('click', () => {
            this.showScreen('home');
        });

        document.getElementById('home-btn').addEventListener('click', () => {
            this.showScreen('home');
        });
        
        // Share leaderboard button
        document.getElementById('share-leaderboard-btn').addEventListener('click', () => {
            this.shareLeaderboard();
        });
        
        // Logout button
        document.getElementById('logout-btn').addEventListener('click', () => {
            this.logout();
        });
    }

    async registerUser() {
        const name = document.getElementById('user-name').value.trim();
        const phone = document.getElementById('user-phone').value.trim();

        if (!name || !phone) {
            alert('يرجى إدخال جميع البيانات');
            return;
        }

        // Validate phone number (basic validation)
        if (!/^[+]?[0-9]{10,15}$/.test(phone)) {
            alert('يرجى إدخال رقم هاتف صحيح');
            return;
        }

        try {
            // Check if user already exists
            const existingUser = await db.getUserByPhone(phone);
            
            if (existingUser.data) {
                // User exists - check if name matches exactly
                if (existingUser.data.name.trim() !== name.trim()) {
                    alert(`هذا الرقم مسجل باسم آخر: ${existingUser.data.name}\nيرجى إدخال الاسم الصحيح للدخول`);
                    // Clear the name field to prompt correct entry
                    document.getElementById('user-name').value = '';
                    document.getElementById('user-name').focus();
                    return;
                }
                
                // Name and phone match - allow entry
                this.currentUser = existingUser.data;
                this.showWelcomeMessage(`مرحباً بعودتك ${this.currentUser.name}!`);
                
                // Track returning user activity
                await db.trackUserActivity('user_login', {
                    userId: this.currentUser.id,
                    name: this.currentUser.name
                });
            } else {
                // Create new user
                const result = await db.createUser({ name, phone });
                if (result.success) {
                    this.currentUser = result.data;
                    this.showWelcomeMessage(`مرحباً ${this.currentUser.name}! تم تسجيلك بنجاح`);
                    
                    // Track new user registration
                    await db.trackUserActivity('user_registered', {
                        userId: this.currentUser.id,
                        name: this.currentUser.name,
                        phone: phone
                    });
                } else {
                    alert('حدث خطأ في التسجيل: ' + result.error);
                    return;
                }
            }

            // Update user info display
            this.updateUserInfoDisplay();
            
            // Store user data for automatic login
            this.storeUserForAutoLogin();
            
            // Load leaderboard
            await this.loadLeaderboard();
            
            // Show home screen
            this.showScreen('home');
            
        } catch (error) {
            console.error('Registration error:', error);
            alert('حدث خطأ في التسجيل');
        }
    }

    showWelcomeMessage(message) {
        const toast = document.createElement('div');
        toast.className = 'fixed top-4 right-4 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50';
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            document.body.removeChild(toast);
        }, 3000);
    }

    // Store user data for automatic login
    storeUserForAutoLogin() {
        if (this.currentUser) {
            const userData = {
                id: this.currentUser.id,
                name: this.currentUser.name,
                phone: this.currentUser.phone,
                total_points: this.currentUser.total_points,
                loginTime: new Date().toISOString()
            };
            
            localStorage.setItem('islamic_quiz_user', JSON.stringify(userData));
        }
    }

    // Clear stored user data (for logout functionality)
    clearStoredUser() {
        localStorage.removeItem('islamic_quiz_user');
    }

    // Logout functionality
    logout() {
        if (confirm('هل أنت متأكد من أنك تريد تسجيل الخروج؟')) {
            this.currentUser = null;
            this.clearStoredUser();
            
            // Clear form fields
            document.getElementById('user-name').value = '';
            document.getElementById('user-phone').value = '';
            
            // Hide logout button
            document.getElementById('logout-btn').classList.add('hidden');
            
            // Show success message
            this.showWelcomeMessage('تم تسجيل الخروج بنجاح');
            
            // Go back to registration screen
            setTimeout(() => {
                this.showScreen('registration');
            }, 1500);
        }
    }

    updateUserInfoDisplay() {
        if (this.currentUser) {
            const userInfo = document.getElementById('user-info');
            const logoutBtn = document.getElementById('logout-btn');
            const playerLevel = document.getElementById('player-level');
            const totalPoints = document.getElementById('total-points');
            
            // Calculate and display Islamic level
            const levelInfo = this.calculateIslamicLevel(this.currentUser.total_points);
            
            // Mobile-optimized layout
            userInfo.innerHTML = `
                <div class="text-center lg:text-right">
                    <div class="font-semibold text-xs sm:text-sm truncate">${this.currentUser.name}</div>
                    <div class="text-xs text-gray-500">${this.currentUser.total_points} نقطة</div>
                </div>
            `;
            
            // Update level and points displays if elements exist
            if (playerLevel) {
                playerLevel.textContent = levelInfo.name;
            }
            if (totalPoints) {
                totalPoints.textContent = this.currentUser.total_points;
            }
            
            // Show logout button
            logoutBtn.classList.remove('hidden');
        } else {
            // Hide logout button if no user
            const logoutBtn = document.getElementById('logout-btn');
            logoutBtn.classList.add('hidden');
        }
    }

    calculateIslamicLevel(totalPoints) {
        if (totalPoints < 500) {
            return {
                name: 'طالب علم',
                emoji: '🌱',
                range: '0-500 نقطة',
                color: 'text-green-600'
            };
        } else if (totalPoints < 1500) {
            return {
                name: 'طالب علم متميز',
                emoji: '📚',
                range: '501-1500 نقطة',
                color: 'text-blue-600'
            };
        } else if (totalPoints < 3000) {
            return {
                name: 'عالم فقيه',
                emoji: '🕌',
                range: '1501-3000 نقطة',
                color: 'text-yellow-600'
            };
        } else if (totalPoints < 5000) {
            return {
                name: 'فقيه متقن',
                emoji: '🤲',
                range: '3001-5000 نقطة',
                color: 'text-purple-600'
            };
        } else {
            return {
                name: 'علامة مشهور',
                emoji: '🎆',
                range: '5000+ نقطة',
                color: 'text-orange-600'
            };
        }
    }

    async loadLeaderboard() {
        try {
            const result = await db.getLeaderboard(10);
            if (result.success) {
                this.displayLeaderboard(result.data);
            }
        } catch (error) {
            console.error('Error loading leaderboard:', error);
        }
    }

    displayLeaderboard(users) {
        const leaderboard = document.getElementById('leaderboard');
        leaderboard.innerHTML = '';

        if (users.length === 0) {
            leaderboard.innerHTML = '<div class="text-center text-gray-500">لا توجد نتائج بعد</div>';
            return;
        }

        users.forEach((user, index) => {
            const rank = index + 1;
            const trophy = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`;
            const levelInfo = this.calculateIslamicLevel(user.total_points);
            
            const userCard = document.createElement('div');
            userCard.className = `flex items-center justify-between p-4 rounded-xl ${rank <= 3 ? 'bg-gradient-to-r from-yellow-100 to-yellow-200' : 'bg-gray-50'}`;
            
            userCard.innerHTML = `
                <div class="flex items-center gap-4">
                    <div class="text-2xl font-bold ${rank <= 3 ? 'text-yellow-600' : 'text-gray-600'}">
                        ${trophy}
                    </div>
                    <div>
                        <div class="font-semibold text-gray-800">${user.name}</div>
                        <div class="text-sm text-gray-600">${user.games_played} مباراة</div>
                        <div class="text-xs ${levelInfo.color} font-medium">${levelInfo.emoji} ${levelInfo.name}</div>
                    </div>
                </div>
                <div class="text-xl font-bold text-islamic-green">
                    ${user.total_points} نقطة
                </div>
            `;
            
            leaderboard.appendChild(userCard);
        });
    }

    async loginAdmin() {
        const code = document.getElementById('admin-code').value.trim();

        if (!code) {
            alert('يرجى إدخال رمز الوصول');
            return;
        }

        // Validate code format (6 digits)
        if (!/^\d{6}$/.test(code)) {
            alert('رمز الوصول يجب أن يكون 6 أرقام');
            return;
        }

        try {
            const result = await db.verifyAdminCode(code);
            
            if (result.success) {
                this.isAdmin = true;
                document.getElementById('admin-login').style.display = 'none';
                document.getElementById('admin-content').style.display = 'block';
                
                // Load admin data
                await this.loadAdminData();
                
                // Show success message
                this.showWelcomeMessage('تم تسجيل دخول المشرف بنجاح');
                
                // Clear the code field for security
                document.getElementById('admin-code').value = '';
            } else {
                alert('رمز الوصول غير صحيح');
                // Clear the code field
                document.getElementById('admin-code').value = '';
                document.getElementById('admin-code').focus();
            }
        } catch (error) {
            console.error('Admin login error:', error);
            alert('حدث خطأ في تسجيل الدخول');
        }
    }

    async loadAdminData() {
        console.log('Loading admin data...');
        
        // Test database connection first
        console.log('Testing database connection...');
        const connectionTest = await db.testConnection();
        if (!connectionTest.success) {
            this.showErrorMessage('فشل في الاتصال بقاعدة البيانات: ' + connectionTest.error);
            console.error('Database connection failed:', connectionTest.error);
        } else {
            console.log('Database connection successful');
        }
        
        // Setup admin-specific event handlers
        this.setupAdminEventHandlers();
        
        // Load all admin data in parallel for better performance
        try {
            console.log('Loading all admin sections...');
            await Promise.all([
                this.loadStatistics(),
                this.loadAllQuestions(),
                this.loadAllUsers(),
                this.loadAllNotifications()
            ]);
            console.log('All admin data loaded successfully');
        } catch (error) {
            console.error('Error loading some admin data:', error);
            this.showErrorMessage('بعض البيانات لم يتم تحميلها بشكل صحيح. يرجى المحاولة مرة أخرى.');
        }
    }

    setupAdminEventHandlers() {
        console.log('Setting up admin event handlers...');
        
        // Wait a moment for the DOM to be fully rendered
        setTimeout(() => {
            // Remove existing handlers to prevent duplicates
            const notificationForm = document.getElementById('add-notification-form');
            if (notificationForm) {
                // Clone node to remove all event listeners
                const newForm = notificationForm.cloneNode(true);
                notificationForm.parentNode.replaceChild(newForm, notificationForm);
                
                // Add fresh event listener
                newForm.addEventListener('submit', (e) => {
                    e.preventDefault();
                    console.log('Notification form submitted');
                    this.addNotification();
                });
                console.log('Notification form event handler attached');
            } else {
                console.error('Notification form not found!');
            }
            
            // Test button handler
            const testBtn = document.getElementById('test-notification-btn');
            if (testBtn) {
                // Remove existing event listeners
                const newTestBtn = testBtn.cloneNode(true);
                testBtn.parentNode.replaceChild(newTestBtn, testBtn);
                
                newTestBtn.addEventListener('click', () => {
                    console.log('Test button clicked');
                    this.testNotificationSystem();
                });
                console.log('Test button event handler attached');
            } else {
                console.error('Test button not found!');
            }
            
            // Setup question form handler as well
            const questionForm = document.getElementById('add-question-form');
            if (questionForm) {
                const newQuestionForm = questionForm.cloneNode(true);
                questionForm.parentNode.replaceChild(newQuestionForm, questionForm);
                
                newQuestionForm.addEventListener('submit', (e) => {
                    e.preventDefault();
                    console.log('Question form submitted');
                    this.addQuestion();
                });
                console.log('Question form event handler attached');
            }
        }, 100);
    }

    // Notification Management Methods
    async addNotification() {
        console.log('Starting addNotification method');
        
        try {
            const title = document.getElementById('notification-title')?.value?.trim();
            const message = document.getElementById('notification-message')?.value?.trim();
            const type = document.getElementById('notification-type')?.value;
            const priority = parseInt(document.getElementById('notification-priority')?.value || '1');
            const startDate = document.getElementById('notification-start')?.value;
            const endDate = document.getElementById('notification-end')?.value;
            const showOnce = document.getElementById('notification-show-once')?.checked;
            const isActive = document.getElementById('notification-active')?.checked;

            console.log('Form values:', { title, message, type, priority, startDate, endDate, showOnce, isActive });

            // Validate form inputs
            if (!title || !message) {
                this.showErrorMessage('يرجى إدخال العنوان والمحتوى');
                return;
            }

            if (title.length < 3) {
                this.showErrorMessage('العنوان يجب أن يكون 3 أحرف على الأقل');
                return;
            }

            if (message.length < 10) {
                this.showErrorMessage('المحتوى يجب أن يكون 10 أحرف على الأقل');
                return;
            }

            // Validate dates if provided
            if (startDate && endDate) {
                const start = new Date(startDate);
                const end = new Date(endDate);
                if (start >= end) {
                    this.showErrorMessage('تاريخ النهاية يجب أن يكون بعد تاريخ البداية');
                    return;
                }
            }

            // Show loading state
            const submitBtn = document.querySelector('#add-notification-form button[type="submit"]');
            if (submitBtn) {
                const originalText = submitBtn.textContent;
                submitBtn.textContent = 'جاري الإضافة...';
                submitBtn.disabled = true;
            }

            const notificationData = {
                title,
                message,
                type: type || 'info',
                priority: priority || 1,
                start_date: startDate || null,
                end_date: endDate || null,
                show_once: showOnce || false,
                is_active: isActive !== false // Default to true if undefined
            };

            console.log('Calling db.addNotification with:', notificationData);
            const result = await db.addNotification(notificationData);
            console.log('Result from addNotification:', result);
            
            // Restore button state
            if (submitBtn) {
                submitBtn.textContent = 'إضافة الإشعار';
                submitBtn.disabled = false;
            }
            
            if (result.success) {
                this.showSuccessMessage('تم إضافة الإشعار بنجاح!');
                
                // Clear form
                const form = document.getElementById('add-notification-form');
                if (form) {
                    form.reset();
                    // Reset active checkbox to true
                    const activeCheckbox = document.getElementById('notification-active');
                    if (activeCheckbox) activeCheckbox.checked = true;
                }
                
                // Reload notifications
                await this.loadAllNotifications();
                await this.loadNotifications(); // Also refresh the main notification system
            } else {
                console.error('Failed to add notification:', result.error);
                this.showErrorMessage('حدث خطأ في إضافة الإشعار: ' + result.error);
            }
        } catch (error) {
            console.error('Exception in addNotification:', error);
            this.showErrorMessage('حدث خطأ غير متوقع في إضافة الإشعار: ' + error.message);
            
            // Restore button state in case of error
            const submitBtn = document.querySelector('#add-notification-form button[type="submit"]');
            if (submitBtn) {
                submitBtn.textContent = 'إضافة الإشعار';
                submitBtn.disabled = false;
            }
        }
    }

    showSuccessMessage(message) {
        const toast = document.createElement('div');
        toast.className = 'toast success fixed top-4 right-4 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50';
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            if (document.body.contains(toast)) {
                document.body.removeChild(toast);
            }
        }, 4000);
    }

    showErrorMessage(message) {
        const toast = document.createElement('div');
        toast.className = 'toast error fixed top-4 right-4 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg z-50';
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            if (document.body.contains(toast)) {
                document.body.removeChild(toast);
            }
        }, 5000);
    }

    async testNotificationSystem() {
        console.log('Testing notification system...');
        
        try {
            // Test database connection
            const connectionTest = await db.testConnection();
            console.log('Connection test result:', connectionTest);
            
            if (connectionTest.success) {
                this.showSuccessMessage('تم الاتصال بقاعدة البيانات بنجاح!');
                
                // Test adding a simple notification
                const testNotification = {
                    title: 'اختبار النظام',
                    message: 'هذا إشعار تجريبي للتأكد من عمل النظام',
                    type: 'info',
                    priority: 1,
                    is_active: true,
                    show_once: false
                };
                
                console.log('Adding test notification:', testNotification);
                const result = await db.addNotification(testNotification);
                console.log('Test notification result:', result);
                
                if (result.success) {
                    this.showSuccessMessage('تم إضافة الإشعار التجريبي بنجاح!');
                    await this.loadAllNotifications();
                } else {
                    this.showErrorMessage('فشل في إضافة الإشعار التجريبي: ' + result.error);
                }
            } else {
                this.showErrorMessage('فشل في الاتصال بقاعدة البيانات: ' + connectionTest.error);
            }
        } catch (error) {
            console.error('Test failed:', error);
            this.showErrorMessage('فشل في اختبار النظام: ' + error.message);
        }
    }

    // Leaderboard Sharing Functionality
    async shareLeaderboard() {
        try {
            const result = await db.getLeaderboard(5); // Get top 5 players
            if (result.success && result.data.length > 0) {
                await this.generateLeaderboardImage(result.data);
            } else {
                this.showErrorMessage('لا توجد بيانات لمشاركتها حالياً');
            }
        } catch (error) {
            console.error('Error sharing leaderboard:', error);
            this.showErrorMessage('حدث خطأ في مشاركة لوحة المتصدرين');
        }
    }

    async generateLeaderboardImage(leaderboardData) {
        const canvas = document.getElementById('leaderboard-canvas');
        const ctx = canvas.getContext('2d');
        
        // Add roundRect polyfill if not available
        if (!ctx.roundRect) {
            ctx.roundRect = function(x, y, width, height, radius) {
                this.beginPath();
                this.moveTo(x + radius, y);
                this.lineTo(x + width - radius, y);
                this.quadraticCurveTo(x + width, y, x + width, y + radius);
                this.lineTo(x + width, y + height - radius);
                this.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
                this.lineTo(x + radius, y + height);
                this.quadraticCurveTo(x, y + height, x, y + height - radius);
                this.lineTo(x, y + radius);
                this.quadraticCurveTo(x, y, x + radius, y);
                this.closePath();
            };
        }
        
        // Set canvas size
        canvas.width = 800;
        canvas.height = 1000;
        
        // Clear canvas
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Create gradient background
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, '#667eea');
        gradient.addColorStop(1, '#764ba2');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Add decorative pattern
        this.drawPattern(ctx, canvas.width, canvas.height);
        
        // Main container
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.roundRect(40, 80, canvas.width - 80, canvas.height - 160, 20);
        ctx.fill();
        
        // Site logo and title
        ctx.fillStyle = '#2E8B57';
        ctx.font = 'bold 48px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('⚔', canvas.width / 2, 180);
        
        ctx.fillStyle = '#2E8B57';
        ctx.font = 'bold 36px Arial';
        ctx.fillText('ميدان المعرفة', canvas.width / 2, 230);
        
        // Subtitle
        ctx.fillStyle = '#666';
        ctx.font = '24px Arial';
        ctx.fillText('🏆 لوحة المتصدرين', canvas.width / 2, 280);
        
        // Current date
        const now = new Date();
        const dateStr = now.toLocaleDateString('ar-SA');
        ctx.fillStyle = '#888';
        ctx.font = '18px Arial';
        ctx.fillText(dateStr, canvas.width / 2, 310);
        
        // Draw leaderboard entries
        let yPos = 380;
        leaderboardData.forEach((user, index) => {
            this.drawLeaderboardEntry(ctx, user, index, yPos, canvas.width);
            yPos += 100;
        });
        
        // Footer
        ctx.fillStyle = '#888';
        ctx.font = '16px Arial';
        ctx.fillText('اختبر معلوماتك الإسلامية واربح النقاط!', canvas.width / 2, canvas.height - 100);
        
        // Social media hashtag
        ctx.fillStyle = '#667eea';
        ctx.font = 'bold 18px Arial';
        ctx.fillText('#ميدان_المعرفة #تعلم_الإسلام', canvas.width / 2, canvas.height - 60);
        
        // Download the image
        this.downloadImage(canvas);
    }
    
    drawPattern(ctx, width, height) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        
        // Draw geometric pattern
        for (let i = 0; i < width; i += 60) {
            for (let j = 0; j < height; j += 60) {
                ctx.beginPath();
                ctx.arc(i, j, 15, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
    }
    
    drawLeaderboardEntry(ctx, user, index, y, canvasWidth) {
        const rank = index + 1;
        const trophyEmoji = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🏅';
        
        // Entry background
        const bgColor = rank <= 3 ? 
            `rgba(${rank === 1 ? '255, 215, 0' : rank === 2 ? '192, 192, 192' : '205, 127, 50'}, 0.2)` :
            'rgba(107, 114, 128, 0.1)';
        
        ctx.fillStyle = bgColor;
        ctx.roundRect(80, y - 30, canvasWidth - 160, 80, 10);
        ctx.fill();
        
        // Rank and trophy
        ctx.font = 'bold 32px Arial';
        ctx.fillStyle = '#374151';
        ctx.textAlign = 'left';
        ctx.fillText(trophyEmoji, 110, y + 5);
        
        ctx.font = 'bold 28px Arial';
        ctx.fillText(`#${rank}`, 160, y + 5);
        
        // User name
        ctx.font = 'bold 24px Arial';
        ctx.fillStyle = '#1f2937';
        ctx.fillText(user.name, 220, y + 5);
        
        // Points
        ctx.font = 'bold 20px Arial';
        ctx.fillStyle = '#2E8B57';
        ctx.textAlign = 'right';
        ctx.fillText(`${user.total_points} نقطة`, canvasWidth - 110, y + 5);
        
        // Games played
        ctx.font = '16px Arial';
        ctx.fillStyle = '#6b7280';
        ctx.fillText(`${user.games_played} مباراة`, canvasWidth - 110, y + 25);
    }
    
    downloadImage(canvas) {
        try {
            // Convert canvas to blob
            canvas.toBlob((blob) => {
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.download = `ميدان-المعرفة-لوحة-المتصدرين-${new Date().getTime()}.png`;
                link.href = url;
                
                // Trigger download
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Clean up
                URL.revokeObjectURL(url);
                
                this.showSuccessMessage('تم تحميل صورة لوحة المتصدرين بنجاح! 📸');
            }, 'image/png', 0.95);
        } catch (error) {
            console.error('Error downloading image:', error);
            this.showErrorMessage('حدث خطأ في تحميل الصورة');
        }
    }

    async loadAllNotifications() {
        try {
            console.log('Loading all notifications for admin...');
            const result = await db.getAllNotifications();
            console.log('All notifications result:', result);
            
            if (result.success && result.data) {
                console.log('Found', result.data.length, 'total notifications');
                this.displayNotificationsInAdmin(result.data);
            } else {
                console.log('No notifications found or error occurred');
                this.displayNotificationsInAdmin([]);
            }
        } catch (error) {
            console.error('Error loading notifications for admin:', error);
            this.displayNotificationsInAdmin([]);
        }
    }

    displayNotificationsInAdmin(notifications) {
        const notificationsList = document.getElementById('notifications-list');
        
        if (!notificationsList) {
            console.error('Notifications list container not found!');
            return;
        }
        
        notificationsList.innerHTML = '';

        if (!notifications || notifications.length === 0) {
            notificationsList.innerHTML = '<div class="text-center text-gray-500 p-8">لا توجد إشعارات بعد. يمكنك إضافة إشعارات جديدة من النموذج أعلاه.</div>';
            return;
        }

        notifications.forEach(notification => {
            const notificationCard = document.createElement('div');
            notificationCard.className = `bg-gray-50 p-4 rounded-lg border-r-4 mb-4 ${
                notification.type === 'warning' ? 'border-yellow-500' :
                notification.type === 'success' ? 'border-green-500' :
                notification.type === 'contest' ? 'border-purple-500' :
                'border-blue-500'
            }`;
            
            const typeColors = {
                'info': 'text-blue-600',
                'success': 'text-green-600',
                'warning': 'text-yellow-600',
                'announcement': 'text-blue-600',
                'contest': 'text-purple-600',
                'update': 'text-gray-600'
            };
            
            const typeNames = {
                'info': 'معلومات',
                'success': 'نجاح',
                'warning': 'تحذير',
                'announcement': 'إعلان',
                'contest': 'مسابقة',
                'update': 'تحديث'
            };
            
            notificationCard.innerHTML = `
                <div class="flex justify-between items-start mb-3">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-2">
                            <h4 class="font-bold text-gray-800">${notification.title || 'بدون عنوان'}</h4>
                            <span class="px-2 py-1 text-xs rounded-full bg-gray-200 ${typeColors[notification.type] || 'text-gray-600'}">
                                ${typeNames[notification.type] || notification.type}
                            </span>
                            <span class="px-2 py-1 text-xs rounded-full ${notification.is_active ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'}">
                                ${notification.is_active ? 'نشط' : 'غير نشط'}
                            </span>
                        </div>
                        <p class="text-gray-600 text-sm mb-2">${notification.message || 'بدون محتوى'}</p>
                        <div class="flex flex-wrap gap-4 text-xs text-gray-500">
                            <span>الأولوية: ${notification.priority || 1}</span>
                            ${notification.start_date ? `<span>البداية: ${new Date(notification.start_date).toLocaleDateString('ar-SA')}</span>` : ''}
                            ${notification.end_date ? `<span>النهاية: ${new Date(notification.end_date).toLocaleDateString('ar-SA')}</span>` : ''}
                            ${notification.show_once ? '<span class="text-orange-600">يظهر مرة واحدة</span>' : ''}
                        </div>
                        <div class="text-xs text-gray-400 mt-1">
                            تم الإنشاء: ${notification.created_at ? new Date(notification.created_at).toLocaleDateString('ar-SA') : 'غير محدد'}
                        </div>
                    </div>
                    <div class="flex gap-2 ml-4">
                        <button onclick="window.islamicQuiz.toggleNotificationStatus(${notification.id}, ${!notification.is_active})" 
                                class="px-3 py-1 text-xs rounded ${notification.is_active ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'} text-white transition-colors">
                            ${notification.is_active ? 'إلغاء التفعيل' : 'تفعيل'}
                        </button>
                        <button onclick="window.islamicQuiz.deleteNotificationPrompt(${notification.id})" 
                                class="px-3 py-1 text-xs bg-red-500 hover:bg-red-600 text-white rounded transition-colors">
                            حذف
                        </button>
                    </div>
                </div>
            `;
            
            notificationsList.appendChild(notificationCard);
        });
    }

    async deleteNotificationPrompt(notificationId) {
        if (confirm('هل أنت متأكد من حذف هذا الإشعار؟')) {
            await this.deleteNotification(notificationId);
        }
    }
    
    async deleteNotification(notificationId) {
        try {
            console.log('Deleting notification with ID:', notificationId);
            const result = await db.deleteNotification(notificationId);
            
            if (result.success) {
                this.showSuccessMessage('تم حذف الإشعار بنجاح');
                await this.loadAllNotifications();
                await this.loadNotifications(); // Also refresh the main notification system
            } else {
                this.showErrorMessage('حدث خطأ في حذف الإشعار: ' + result.error);
            }
        } catch (error) {
            console.error('Error deleting notification:', error);
            this.showErrorMessage('حدث خطأ في حذف الإشعار: ' + error.message);
        }
    }

    async toggleNotificationStatus(notificationId, isActive) {
        try {
            console.log(`Toggling notification ${notificationId} to ${isActive ? 'active' : 'inactive'}`);
            const result = await db.toggleNotificationStatus(notificationId, isActive);
            
            if (result.success) {
                await this.loadAllNotifications();
                await this.loadNotifications(); // Also refresh the main notification system
                this.showSuccessMessage(`تم ${isActive ? 'تفعيل' : 'إلغاء تفعيل'} الإشعار بنجاح`);
            } else {
                this.showErrorMessage('حدث خطأ في تغيير حالة الإشعار: ' + result.error);
            }
        } catch (error) {
            console.error('Error toggling notification status:', error);
            this.showErrorMessage('حدث خطأ في تغيير حالة الإشعار: ' + error.message);
        }
    }


    selectGameMode(mode) {
        console.log('selectGameMode called with:', mode); // Debug log
        this.gameMode = mode;
        
        // Update button states
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.remove('bg-islamic-green', 'bg-islamic-blue', 'text-white');
            btn.classList.add('bg-white');
        });
        
        const selectedBtn = mode === 'single' ? 
            document.getElementById('single-player-btn') : 
            document.getElementById('multiplayer-btn');
        
        if (mode === 'single') {
            selectedBtn.classList.remove('bg-white', 'text-islamic-green');
            selectedBtn.classList.add('bg-islamic-green', 'text-white');
        } else {
            selectedBtn.classList.remove('bg-white', 'text-islamic-blue');
            selectedBtn.classList.add('bg-islamic-blue', 'text-white');
        }
        
        // Show categories
        const categoriesSection = document.getElementById('categories');
        if (categoriesSection) {
            categoriesSection.classList.remove('hidden');
            console.log('Categories section shown'); // Debug log
        } else {
            console.error('Categories section not found!'); // Debug log
        }
    }

    selectCategory(category) {
        console.log('selectCategory called with:', category); // Debug log
        
        // Check if user is logged in
        if (!this.currentUser) {
            alert('يرجى تسجيل الدخول أولاً');
            return;
        }
        
        // Check if game mode is selected
        if (!this.gameMode) {
            alert('يرجى اختيار نمط اللعب أولاً (لاعب واحد أو لاعبان)');
            return;
        }
        
        this.selectedCategory = category;
        console.log('Selected category:', this.selectedCategory); // Debug log
        console.log('Game mode:', this.gameMode); // Debug log
        
        // Track category selection
        db.trackUserActivity('category_selected', {
            category: category,
            gameMode: this.gameMode,
            userId: this.currentUser.id
        });
        
        this.startGame();
    }

    startGame() {
        if (!this.gameMode || !this.selectedCategory) return;

        // Reset game session
        this.gameSession = {
            player1: { score: 0, answers: [] },
            player2: { score: 0, answers: [] },
            currentPlayer: 1
        };
        this.currentQuestionIndex = 0;

        // Load questions for selected category
        this.loadQuestions();
        
        // Track game start
        db.trackUserActivity('game_started', {
            category: this.selectedCategory,
            gameMode: this.gameMode,
            userId: this.currentUser.id
        });
        
        // Show game screen
        this.showScreen('game');
        
        // Start first question
        this.nextQuestion();
    }

    async loadAllQuestions() {
        try {
            console.log('Loading all questions for admin...');
            const result = await db.getQuestions();
            console.log('Questions result:', result);
            
            if (result.success && result.data) {
                console.log('Found', result.data.length, 'questions');
                this.displayQuestionsInAdmin(result.data);
            } else {
                console.log('No questions found or error occurred');
                this.displayQuestionsInAdmin([]);
            }
        } catch (error) {
            console.error('Error loading questions for admin:', error);
            this.displayQuestionsInAdmin([]);
        }
    }

    displayQuestionsInAdmin(questions) {
        const questionsList = document.getElementById('questions-list');
        
        if (!questionsList) {
            console.error('Questions list container not found!');
            return;
        }
        
        questionsList.innerHTML = '';

        if (!questions || questions.length === 0) {
            questionsList.innerHTML = '<div class="text-center text-gray-500 p-8">لا توجد أسئلة بعد. يمكنك إضافة أسئلة جديدة أو استيراد الأسئلة من الملف.</div>';
            return;
        }

        questions.forEach(question => {
            const questionCard = document.createElement('div');
            questionCard.className = 'bg-gray-50 p-4 rounded-lg border mb-4';
            
            // Ensure options is an array
            let optionsArray = question.options;
            if (typeof optionsArray === 'string') {
                try {
                    optionsArray = JSON.parse(optionsArray);
                } catch (e) {
                    optionsArray = [];
                }
            }
            
            questionCard.innerHTML = `
                <div class="flex justify-between items-start mb-3">
                    <div class="flex-1">
                        <div class="font-semibold text-gray-800 mb-2">${question.question || 'سؤال غير محدد'}</div>
                        <div class="text-sm text-gray-600 mb-2">القسم: ${question.category || 'غير محدد'}</div>
                        <div class="text-xs text-gray-500 mb-2">
                            الخيارات: ${Array.isArray(optionsArray) ? optionsArray.join(' | ') : 'غير محددة'}
                        </div>
                        <div class="text-xs text-green-600 mt-1">
                            الإجابة الصحيحة: ${Array.isArray(optionsArray) && optionsArray[question.correct] ? optionsArray[question.correct] : 'غير محددة'}
                        </div>
                        <div class="text-xs text-gray-400 mt-2">
                            التفسير: ${question.explanation || 'لا يوجد تفسير'}
                        </div>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="window.islamicQuiz.editQuestion(${question.id})" 
                                class="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm">
                            تعديل
                        </button>
                        <button onclick="window.islamicQuiz.deleteQuestionPrompt(${question.id})" 
                                class="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded text-sm">
                            حذف
                        </button>
                    </div>
                </div>
            `;
            
            questionsList.appendChild(questionCard);
        });
    }

    async addQuestion() {
        try {
            const category = document.getElementById('question-category')?.value;
            const questionText = document.getElementById('question-text')?.value?.trim();
            const option1 = document.getElementById('option-1')?.value?.trim();
            const option2 = document.getElementById('option-2')?.value?.trim();
            const option3 = document.getElementById('option-3')?.value?.trim();
            const option4 = document.getElementById('option-4')?.value?.trim();
            const correct = parseInt(document.getElementById('correct-answer')?.value || '0');
            const explanation = document.getElementById('explanation')?.value?.trim();

            console.log('Adding question with data:', { category, questionText, option1, option2, option3, option4, correct, explanation });

            if (!category || !questionText || !option1 || !option2 || !option3 || !option4 || !explanation) {
                this.showErrorMessage('يرجى إدخال جميع البيانات المطلوبة');
                return;
            }

            // Prevent adding to mixed category
            if (category === 'متنوعة') {
                this.showErrorMessage('لا يمكن إضافة أسئلة لقسم الأسئلة المتنوعة مباشرة. يرجى اختيار قسم آخر.');
                return;
            }

            // Show loading state
            const submitBtn = document.querySelector('#add-question-form button[type="submit"]');
            if (submitBtn) {
                const originalText = submitBtn.textContent;
                submitBtn.textContent = 'جاري الإضافة...';
                submitBtn.disabled = true;
            }

            const questionData = {
                category,
                question: questionText,
                options: [option1, option2, option3, option4],
                correct,
                explanation
            };

            console.log('Calling db.addQuestion with:', questionData);
            const result = await db.addQuestion(questionData);
            console.log('Question add result:', result);
            
            // Restore button state
            if (submitBtn) {
                submitBtn.textContent = 'إضافة السؤال';
                submitBtn.disabled = false;
            }
            
            if (result.success) {
                this.showSuccessMessage('تم إضافة السؤال بنجاح!');
                
                // Clear form
                const form = document.getElementById('add-question-form');
                if (form) {
                    form.reset();
                }
                
                // Reload questions
                await this.loadAllQuestions();
                await this.loadQuestionsFromDB(); // Refresh questions cache
            } else {
                console.error('Failed to add question:', result.error);
                this.showErrorMessage('حدث خطأ في إضافة السؤال: ' + result.error);
            }
        } catch (error) {
            console.error('Exception in addQuestion:', error);
            this.showErrorMessage('حدث خطأ غير متوقع في إضافة السؤال: ' + error.message);
            
            // Restore button state in case of error
            const submitBtn = document.querySelector('#add-question-form button[type="submit"]');
            if (submitBtn) {
                submitBtn.textContent = 'إضافة السؤال';
                submitBtn.disabled = false;
            }
        }
    }
    // Helper methods for question management
    async deleteQuestionPrompt(questionId) {
        if (confirm('هل أنت متأكد من حذف هذا السؤال؟')) {
            await this.deleteQuestion(questionId);
        }
    }
    
    async deleteQuestion(questionId) {
        try {
            console.log('Deleting question with ID:', questionId);
            const result = await db.deleteQuestion(questionId);
            
            if (result.success) {
                this.showSuccessMessage('تم حذف السؤال بنجاح');
                await this.loadAllQuestions();
                await this.loadQuestionsFromDB(); // Refresh questions cache
            } else {
                this.showErrorMessage('حدث خطأ في حذف السؤال: ' + result.error);
            }
        } catch (error) {
            console.error('Error deleting question:', error);
            this.showErrorMessage('حدث خطأ في حذف السؤال: ' + error.message);
        }
    }
    
    async editQuestion(questionId) {
        // For now, show an alert that this feature is coming soon
        this.showErrorMessage('ميزة تعديل الأسئلة قريباً. يمكنك حذف السؤال وإضافة سؤال جديد.');
    }

    
    async importAllQuestionsFromJS() {
        try {
            console.log('Starting import of questions from JS file...');
            let totalAdded = 0;
            let totalSkipped = 0;
            
            const categories = Object.keys(questionsData);
            console.log('Categories to import:', categories);
            
            // Show loading message
            const importBtn = document.getElementById('import-questions-btn');
            if (importBtn) {
                const originalText = importBtn.textContent;
                importBtn.textContent = 'جاري الاستيراد...';
                importBtn.disabled = true;
            }
            
            for (const category of categories) {
                const questions = questionsData[category];
                console.log(`Processing ${questions.length} questions for category: ${category}`);
                
                for (const question of questions) {
                    try {
                        // Check if question already exists
                        const existingQuestions = await db.getQuestions(category);
                        const questionExists = existingQuestions.data && existingQuestions.data.some(q => 
                            q.question.trim().toLowerCase() === question.question.trim().toLowerCase()
                        );
                        
                        if (!questionExists) {
                            const questionData = {
                                category: category,
                                question: question.question,
                                options: question.options,
                                correct: question.correct,
                                explanation: question.explanation
                            };
                            
                            const result = await db.addQuestion(questionData);
                            if (result.success) {
                                totalAdded++;
                                console.log(`Added question: ${question.question.substring(0, 50)}...`);
                            } else {
                                console.error('Failed to add question:', result.error);
                            }
                        } else {
                            totalSkipped++;
                            console.log(`Skipped existing question: ${question.question.substring(0, 50)}...`);
                        }
                    } catch (questionError) {
                        console.error('Error processing individual question:', questionError);
                    }
                }
            }
            
            // Restore button state
            if (importBtn) {
                importBtn.textContent = 'استيراد الأسئلة من questions.js';
                importBtn.disabled = false;
            }
            
            this.showSuccessMessage(`تم استيراد الأسئلة بنجاح!\nتم إضافة: ${totalAdded} سؤال\nتم تخطي: ${totalSkipped} سؤال (موجود مسبقاً)`);
            
            // Refresh the questions display
            await this.loadAllQuestions();
            await this.loadQuestionsFromDB();
            
        } catch (error) {
            console.error('Error importing questions from JS:', error);
            
            // Restore button state
            const importBtn = document.getElementById('import-questions-btn');
            if (importBtn) {
                importBtn.textContent = 'استيراد الأسئلة من questions.js';
                importBtn.disabled = false;
            }
            
            this.showErrorMessage('حدث خطأ في استيراد الأسئلة: ' + error.message);
        }
    }

    async loadStatistics() {
        try {
            // Load basic statistics and analytics data
            const [usersResult, questionsResult, gamesResult, analyticsResult] = await Promise.all([
                db.getAllUsers(),
                db.getQuestions(),
                db.getGameStatistics(),
                db.getAnalyticsData()
            ]);

            if (usersResult.success) {
                const users = usersResult.data;
                document.getElementById('total-users').textContent = users.length;
                
                const totalGames = users.reduce((sum, user) => sum + user.games_played, 0);
                const totalPoints = users.reduce((sum, user) => sum + user.total_points, 0);
                const avgScore = totalGames > 0 ? Math.round(totalPoints / totalGames) : 0;
                
                document.getElementById('total-games').textContent = totalGames;
                document.getElementById('avg-score').textContent = avgScore;
                
                // Calculate completion rate
                const completedGames = users.filter(user => user.games_played > 0).length;
                const completionRate = users.length > 0 ? Math.round((completedGames / users.length) * 100) : 0;
                document.getElementById('completion-rate').textContent = completionRate + '%';
                
                // Display top performers
                this.displayTopPerformers(users);
            }

            if (questionsResult.success) {
                document.getElementById('total-questions').textContent = questionsResult.data.length;
                this.displayCategoryStatistics(questionsResult.data);
                this.displayPopularCategories(questionsResult.data, gamesResult.data || []);
            }
            
            if (analyticsResult.success) {
                const analytics = analyticsResult.data;
                document.getElementById('total-views').textContent = analytics.totalViews;
                document.getElementById('active-users-today').textContent = analytics.activeUsersToday;
                document.getElementById('avg-session-time').textContent = analytics.avgSessionTime + 'د';
                
                this.displayRecentActivity(analytics.activities);
                this.displayDailyStats(analytics);
            }

        } catch (error) {
            console.error('Error loading statistics:', error);
        }
    }

    displayCategoryStatistics(questions) {
        const categoryStats = {};
        const categories = ['توحيد', 'فقه', 'سيرة', 'حديث', 'قرآن', 'عامة'];
        
        // Initialize categories
        categories.forEach(cat => {
            categoryStats[cat] = { count: 0, color: this.getCategoryColor(cat) };
        });
        
        // Add mixed category (count is sum of all others)
        categoryStats['متنوعة'] = { count: 0, color: 'bg-gradient-to-br from-orange-100 to-pink-200' };
        
        // Count questions per category
        questions.forEach(q => {
            if (categoryStats[q.category]) {
                categoryStats[q.category].count++;
            }
        });
        
        // Calculate mixed questions count (sum of all categories)
        categoryStats['متنوعة'].count = Object.keys(categoryStats)
            .filter(cat => cat !== 'متنوعة')
            .reduce((sum, cat) => sum + categoryStats[cat].count, 0);
        
        const categoryStatsContainer = document.getElementById('category-stats');
        categoryStatsContainer.innerHTML = '';
        
        Object.entries(categoryStats).forEach(([category, stats]) => {
            const categoryName = category === 'متنوعة' ? 'أسئلة متنوعة' : category;
            const statCard = document.createElement('div');
            statCard.className = `text-center p-4 rounded-xl ${stats.color}`;
            statCard.innerHTML = `
                <div class="text-2xl font-bold text-gray-700 mb-1">${stats.count}</div>
                <div class="text-sm text-gray-600">${categoryName}</div>
            `;
            categoryStatsContainer.appendChild(statCard);
        });
    }

    getCategoryColor(category) {
        const colors = {
            'توحيد': 'bg-green-100 border border-green-200',
            'فقه': 'bg-blue-100 border border-blue-200',
            'سيرة': 'bg-yellow-100 border border-yellow-200',
            'حديث': 'bg-purple-100 border border-purple-200',
            'قرآن': 'bg-indigo-100 border border-indigo-200',
            'عامة': 'bg-red-100 border border-red-200',
            'متنوعة': 'bg-gradient-to-br from-orange-100 to-pink-200 border border-orange-200'
        };
        return colors[category] || 'bg-gray-100 border border-gray-200';
    }

    displayTopPerformers(users) {
        const topUsers = users
            .filter(user => user.games_played > 0)
            .sort((a, b) => b.total_points - a.total_points)
            .slice(0, 5);
        
        const container = document.getElementById('top-performers');
        container.innerHTML = '';
        
        if (topUsers.length === 0) {
            container.innerHTML = '<div class="text-gray-500 text-sm">لا توجد بيانات بعد</div>';
            return;
        }
        
        topUsers.forEach((user, index) => {
            const trophy = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
            const levelInfo = this.calculateIslamicLevel(user.total_points);
            const userEl = document.createElement('div');
            userEl.className = 'flex justify-between items-center py-2 border-b border-gray-200 last:border-b-0';
            userEl.innerHTML = `
                <div class="flex items-center gap-2">
                    <span class="text-lg">${trophy}</span>
                    <div>
                        <span class="text-sm font-medium">${user.name}</span>
                        <div class="text-xs ${levelInfo.color}">${levelInfo.emoji} ${levelInfo.name}</div>
                    </div>
                </div>
                <span class="text-sm text-gray-600">${user.total_points} نقطة</span>
            `;
            container.appendChild(userEl);
        });
    }
    
    displayPopularCategories(questions, games) {
        const categoryGames = {};
        const categories = ['توحيد', 'فقه', 'سيرة', 'حديث', 'قرآن', 'عامة', 'متنوعة'];
        
        // Initialize categories
        categories.forEach(cat => {
            categoryGames[cat] = 0;
        });
        
        // Count games per category
        games.forEach(game => {
            if (categoryGames.hasOwnProperty(game.category)) {
                categoryGames[game.category]++;
            }
        });
        
        const sortedCategories = Object.entries(categoryGames)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 7); // Show 7 instead of 6 to include mixed category
        
        const container = document.getElementById('popular-categories');
        container.innerHTML = '';
        
        if (sortedCategories.every(([,count]) => count === 0)) {
            container.innerHTML = '<div class="text-gray-500 text-sm">لا توجد مباريات بعد</div>';
            return;
        }
        
        const maxGames = Math.max(...sortedCategories.map(([,count]) => count));
        
        sortedCategories.forEach(([category, gamesCount]) => {
            const categoryName = category === 'متنوعة' ? 'أسئلة متنوعة' : category;
            const percentage = maxGames > 0 ? (gamesCount / maxGames) * 100 : 0;
            const categoryEl = document.createElement('div');
            categoryEl.className = 'flex items-center justify-between py-2';
            categoryEl.innerHTML = `
                <div class="flex-1">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-sm font-medium">${categoryName}</span>
                        <span class="text-xs text-gray-600">${gamesCount} مباراة</span>
                    </div>
                    <div class="w-full bg-gray-200 rounded-full h-2">
                        <div class="bg-blue-500 h-2 rounded-full transition-all duration-300" 
                             style="width: ${percentage}%"></div>
                    </div>
                </div>
            `;
            container.appendChild(categoryEl);
        });
    }
    
    displayRecentActivity(activities) {
        const container = document.getElementById('recent-activity');
        container.innerHTML = '';
        
        const recentActivities = activities
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, 10);
        
        if (recentActivities.length === 0) {
            container.innerHTML = '<div class="text-gray-500 text-sm">لا يوجد نشاط بعد</div>';
            return;
        }
        
        recentActivities.forEach(activity => {
            const timeAgo = this.getTimeAgo(activity.timestamp);
            const activityEl = document.createElement('div');
            activityEl.className = 'flex justify-between items-center py-1 text-sm';
            
            const activityText = this.getActivityText(activity.activity);
            activityEl.innerHTML = `
                <span class="text-gray-700">${activityText}</span>
                <span class="text-gray-500 text-xs">${timeAgo}</span>
            `;
            container.appendChild(activityEl);
        });
    }
    
    displayDailyStats(analytics) {
        const container = document.getElementById('daily-stats');
        const today = new Date().toDateString();
        
        // Calculate daily metrics
        const todayViews = analytics.views.filter(v => 
            new Date(v.timestamp).toDateString() === today
        ).length;
        
        const todayActivities = analytics.activities.filter(a => 
            new Date(a.timestamp).toDateString() === today
        ).length;
        
        // Get yesterday for comparison
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toDateString();
        
        const yesterdayViews = analytics.views.filter(v => 
            new Date(v.timestamp).toDateString() === yesterdayStr
        ).length;
        
        container.innerHTML = `
            <div class="flex justify-between items-center py-2 border-b border-gray-200">
                <span class="text-sm font-medium">زيارات اليوم</span>
                <span class="text-sm text-blue-600">${todayViews}</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-gray-200">
                <span class="text-sm font-medium">زيارات أمس</span>
                <span class="text-sm text-gray-600">${yesterdayViews}</span>
            </div>
            <div class="flex justify-between items-center py-2">
                <span class="text-sm font-medium">أنشطة اليوم</span>
                <span class="text-sm text-green-600">${todayActivities}</span>
            </div>
        `;
    }
    
    getTimeAgo(timestamp) {
        const now = new Date();
        const time = new Date(timestamp);
        const diffMs = now - time;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        
        if (diffMins < 1) return 'الآن';
        if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
        if (diffHours < 24) return `منذ ${diffHours} ساعة`;
        return `منذ ${diffDays} يوم`;
    }
    
    getActivityText(activity) {
        const activities = {
            'user_registered': 'تسجيل مستخدم جديد',
            'game_started': 'بدء مباراة',
            'game_completed': 'إنهاء مباراة',
            'question_answered': 'إجابة على سؤال',
            'category_selected': 'اختيار قسم'
        };
        return activities[activity] || 'نشاط غير محدد';
    }


    
    async loadAllUsers() {
        try {
            const result = await db.getAllUsers();
            if (result.success) {
                this.displayUsersInAdmin(result.data);
            }
        } catch (error) {
            console.error('Error loading users for admin:', error);
        }
    }

    displayUsersInAdmin(users) {
        const usersList = document.getElementById('users-list');
        usersList.innerHTML = '';

        users.forEach(user => {
            const userCard = document.createElement('div');
            userCard.className = 'bg-gray-50 p-4 rounded-lg border flex justify-between items-center';
            
            const levelInfo = this.calculateIslamicLevel(user.total_points);
            
            userCard.innerHTML = `
                <div>
                    <div class="font-semibold text-gray-800">${user.name}</div>
                    <div class="text-sm text-gray-600">${user.phone}</div>
                    <div class="text-xs text-gray-500">
                        إجمالي النقاط: ${user.total_points} | عدد المباريات: ${user.games_played}
                    </div>
                    <div class="text-xs ${levelInfo.color} font-medium">
                        ${levelInfo.emoji} ${levelInfo.name} (${levelInfo.range})
                    </div>
                    <div class="text-xs text-gray-400">
                        تاريخ التسجيل: ${new Date(user.created_at).toLocaleDateString('ar')}
                    </div>
                </div>
                <div class="text-lg font-bold text-islamic-green">
                    ${user.total_points} نقطة
                </div>
            `;
            
            usersList.appendChild(userCard);
        });
    }

    loadQuestions() {
        console.log('Loading questions for category:', this.selectedCategory);
        console.log('Available database questions:', Object.keys(this.questionsFromDB));
        console.log('Available JSON questions:', Object.keys(questionsData));
        
        let categoryQuestions;
        
        if (this.selectedCategory === 'متنوعة') {
            // Mixed questions: combine questions from all categories
            categoryQuestions = this.getMixedQuestions();
        } else {
            // Try to use database questions first, fallback to JSON questions
            categoryQuestions = this.questionsFromDB[this.selectedCategory] || questionsData[this.selectedCategory];
        }
        
        console.log('Category questions found:', categoryQuestions?.length || 0);
        
        if (!categoryQuestions || categoryQuestions.length === 0) {
            console.error('No questions found for category:', this.selectedCategory);
            alert('لا توجد أسئلة في هذا القسم');
            return;
        }
        
        // Validate questions have proper structure
        const validQuestions = categoryQuestions.filter(q => {
            if (!q.question || !q.options || !Array.isArray(q.options) || q.options.length !== 4) {
                console.error('Invalid question structure:', q);
                return false;
            }
            return true;
        });
        
        if (validQuestions.length === 0) {
            console.error('No valid questions found for category:', this.selectedCategory);
            alert('لا توجد أسئلة صالحة في هذا القسم');
            return;
        }
        
        console.log('Valid questions:', validQuestions.length);

        // Shuffle questions and take required amount
        this.currentQuestions = this.shuffleArray([...validQuestions])
            .slice(0, this.gameSettings.questionsPerGame);
        
        console.log('Selected questions for game:', this.currentQuestions.length);
    }
    
    getMixedQuestions() {
        const allQuestions = [];
        const categories = ['توحيد', 'فقه', 'سيرة', 'حديث', 'قرآن', 'عامة'];
        
        // Collect questions from all categories
        categories.forEach(category => {
            const categoryQuestions = this.questionsFromDB[category] || questionsData[category] || [];
            // Add category info to each question for better tracking
            const questionsWithCategory = categoryQuestions.map(q => ({
                ...q,
                originalCategory: category
            }));
            allQuestions.push(...questionsWithCategory);
        });
        
        return allQuestions;
    }

    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    nextQuestion() {
        if (this.currentQuestionIndex >= this.currentQuestions.length) {
            this.endGame();
            return;
        }

        const question = this.currentQuestions[this.currentQuestionIndex];
        this.displayQuestion(question);
        this.startTimer();
        this.updateProgress();
        this.updateGameHeader();
    }

    displayQuestion(questionData) {
        console.log('Displaying question:', questionData); // Debug log
        
        document.getElementById('question-text').textContent = questionData.question;
        
        const answersContainer = document.getElementById('answers-container');
        answersContainer.innerHTML = '';

        // Handle options - they might be JSON string or array
        let optionsArray = questionData.options;
        if (typeof optionsArray === 'string') {
            try {
                optionsArray = JSON.parse(optionsArray);
            } catch (e) {
                console.error('Error parsing options JSON:', e);
                console.error('Options data:', optionsArray);
                optionsArray = [];
            }
        }
        
        // Validate options array
        if (!Array.isArray(optionsArray) || optionsArray.length === 0) {
            console.error('Invalid options array:', optionsArray);
            answersContainer.innerHTML = '<div class="text-center text-red-500 p-8">خطأ في تحميل خيارات الإجابة</div>';
            return;
        }
        
        console.log('Options array:', optionsArray); // Debug log

        // Shuffle answer options
        const shuffledOptions = optionsArray.map((option, index) => ({
            text: option,
            originalIndex: index
        }));
        this.shuffleArray(shuffledOptions);

        shuffledOptions.forEach((option, index) => {
            const button = document.createElement('button');
            button.className = 'bg-white hover:bg-islamic-blue hover:text-white border-2 border-gray-300 hover:border-islamic-blue text-gray-800 p-6 rounded-xl font-semibold text-lg transition-all duration-300 transform hover:-translate-y-1 shadow-lg hover:shadow-xl text-center';
            
            // Create span element for text to work with our button styles
            const span = document.createElement('span');
            span.textContent = option.text;
            button.appendChild(span);
            
            button.dataset.originalIndex = option.originalIndex;
            
            button.addEventListener('click', () => {
                this.selectAnswer(parseInt(option.originalIndex));
            });
            
            answersContainer.appendChild(button);
        });
        
        console.log('Question displayed with', shuffledOptions.length, 'options'); // Debug log
    }

    selectAnswer(selectedIndex) {
        const question = this.currentQuestions[this.currentQuestionIndex];
        const isCorrect = selectedIndex === question.correct;
        
        console.log('Answer selected:', selectedIndex, 'Correct:', question.correct, 'Is correct:', isCorrect);
        
        // Handle options - they might be JSON string or array
        let optionsArray = question.options;
        if (typeof optionsArray === 'string') {
            try {
                optionsArray = JSON.parse(optionsArray);
            } catch (e) {
                console.error('Error parsing options in selectAnswer:', e);
                optionsArray = [];
            }
        }
        
        // Disable all answer buttons
        document.querySelectorAll('#answers-container button').forEach(btn => {
            btn.classList.add('pointer-events-none', 'opacity-75');
        });

        // Show correct/incorrect feedback
        document.querySelectorAll('#answers-container button').forEach(btn => {
            const btnIndex = parseInt(btn.dataset.originalIndex);
            if (btnIndex === question.correct) {
                btn.classList.remove('bg-white', 'text-gray-800', 'border-gray-300');
                btn.classList.add('bg-green-500', 'text-white', 'border-green-500');
            } else if (btnIndex === selectedIndex) {
                btn.classList.remove('bg-white', 'text-gray-800', 'border-gray-300');
                btn.classList.add('bg-red-500', 'text-white', 'border-red-500');
            }
        });

        // Record answer
        const currentPlayer = this.gameMode === 'single' ? 'player1' : 
            `player${this.gameSession.currentPlayer}`;
        
        // Safely get the selected and correct answers
        const selectedAnswer = Array.isArray(optionsArray) && optionsArray[selectedIndex] 
            ? optionsArray[selectedIndex] 
            : `خيار ${selectedIndex + 1}`;
        const correctAnswer = Array.isArray(optionsArray) && optionsArray[question.correct] 
            ? optionsArray[question.correct] 
            : `خيار ${question.correct + 1}`;
        
        this.gameSession[currentPlayer].answers.push({
            question: question.question,
            selectedAnswer: selectedAnswer,
            correctAnswer: correctAnswer,
            isCorrect: isCorrect,
            explanation: question.explanation,
            originalCategory: question.originalCategory || this.selectedCategory
        });

        if (isCorrect) {
            this.gameSession[currentPlayer].score += this.calculatePoints();
        } else {
            // Deduct points for wrong answers
            const pointsToDeduct = this.calculatePointsDeduction();
            this.gameSession[currentPlayer].score = Math.max(0, this.gameSession[currentPlayer].score - pointsToDeduct);
        }
        
        // Track question answered
        db.trackUserActivity('question_answered', {
            questionIndex: this.currentQuestionIndex,
            isCorrect: isCorrect,
            category: this.selectedCategory,
            userId: this.currentUser?.id
        });

        // Stop timer
        this.stopTimer();

        // Move to next question after delay
        setTimeout(() => {
            this.currentQuestionIndex++;
            
            if (this.gameMode === 'multiplayer') {
                this.switchPlayer();
            }
            
            this.nextQuestion();
        }, 2000);
    }

    calculatePoints() {
        const basePoints = 100;
        const timeBonus = Math.max(0, this.timeLeft * 2);
        const difficultyMultiplier = this.getDifficultyMultiplier();
        return Math.round((basePoints + timeBonus) * difficultyMultiplier);
    }
    
    calculatePointsDeduction() {
        // Deduct 25% of base points for wrong answers
        const baseDeduction = 25;
        const difficultyMultiplier = this.getDifficultyMultiplier();
        return Math.round(baseDeduction * difficultyMultiplier);
    }
    
    getDifficultyMultiplier() {
        // Different categories have different difficulty multipliers
        const multipliers = {
            'توحيد': 1.2,
            'فقه': 1.3,
            'سيرة': 1.1,
            'حديث': 1.4,
            'قرآن': 1.5,
            'عامة': 1.0,
            'متنوعة': 1.6  // Mixed questions get highest multiplier
        };
        return multipliers[this.selectedCategory] || 1.0;
    }

    switchPlayer() {
        if (this.currentQuestionIndex < this.currentQuestions.length) {
            this.gameSession.currentPlayer = this.gameSession.currentPlayer === 1 ? 2 : 1;
        }
    }

    startTimer() {
        this.timeLeft = this.gameSettings.timePerQuestion;
        this.updateTimerDisplay();
        
        this.timer = setInterval(() => {
            this.timeLeft--;
            this.updateTimerDisplay();
            
            if (this.timeLeft <= 5) {
                document.getElementById('timer').classList.add('warning');
            }
            
            if (this.timeLeft <= 0) {
                this.timeUp();
            }
        }, 1000);
    }

    stopTimer() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        document.getElementById('timer').classList.remove('warning');
    }

    timeUp() {
        this.stopTimer();
        
        // Mark as incorrect answer
        const question = this.currentQuestions[this.currentQuestionIndex];
        const currentPlayer = this.gameMode === 'single' ? 'player1' : 
            `player${this.gameSession.currentPlayer}`;
        
        this.gameSession[currentPlayer].answers.push({
            question: question.question,
            selectedAnswer: 'لم يتم الإجابة (انتهى الوقت)',
            correctAnswer: Array.isArray(question.options) && question.options[question.correct] 
                ? question.options[question.correct] 
                : `خيار ${question.correct + 1}`,
            isCorrect: false,
            explanation: question.explanation,
            originalCategory: question.originalCategory || this.selectedCategory
        });
        
        // Deduct points for timeout (same as wrong answer)
        const pointsToDeduct = this.calculatePointsDeduction();
        this.gameSession[currentPlayer].score = Math.max(0, this.gameSession[currentPlayer].score - pointsToDeduct);

        // Show correct answer
        document.querySelectorAll('#answers-container button').forEach(btn => {
            btn.classList.add('pointer-events-none', 'opacity-75');
            
            const btnIndex = parseInt(btn.dataset.originalIndex);
            if (btnIndex === question.correct) {
                btn.classList.remove('bg-white', 'text-gray-800', 'border-gray-300');
                btn.classList.add('bg-green-500', 'text-white', 'border-green-500');
            }
        });

        // Move to next question after delay
        setTimeout(() => {
            this.currentQuestionIndex++;
            
            if (this.gameMode === 'multiplayer') {
                this.switchPlayer();
            }
            
            this.nextQuestion();
        }, 2000);
    }

    updateTimerDisplay() {
        document.getElementById('timer').textContent = this.timeLeft;
    }

    updateProgress() {
        const progress = ((this.currentQuestionIndex + 1) / this.currentQuestions.length) * 100;
        document.getElementById('progress').style.width = `${progress}%`;
    }

    updateGameHeader() {
        document.getElementById('current-question').textContent = this.currentQuestionIndex + 1;
        document.getElementById('total-questions').textContent = this.currentQuestions.length;
        
        if (this.gameMode === 'multiplayer') {
            const currentPlayerName = this.gameSession.currentPlayer === 1 ? 'اللاعب الأول' : 'اللاعب الثاني';
            document.getElementById('current-player').textContent = currentPlayerName;
        } else {
            document.getElementById('current-player').textContent = 'لاعب واحد';
        }
        
        const currentPlayer = this.gameMode === 'single' ? 'player1' : 
            `player${this.gameSession.currentPlayer}`;
        document.getElementById('score').textContent = `النقاط: ${this.gameSession[currentPlayer].score}`;
    }

    async endGame() {
        this.stopTimer();
        
        // Save game results to database if user is logged in
        if (this.currentUser && this.gameMode === 'single') {
            const player1 = this.gameSession.player1;
            const correctAnswers = player1.answers.filter(a => a.isCorrect).length;
            
            const gameData = {
                category: this.selectedCategory,
                correctAnswers: correctAnswers,
                totalQuestions: this.currentQuestions.length,
                gameMode: this.gameMode
            };
            
            try {
                await db.updateUserStats(this.currentUser.id, player1.score, gameData);
                
                // Update current user data
                this.currentUser.total_points += player1.score;
                this.currentUser.games_played += 1;
                this.updateUserInfoDisplay();
                
                // Refresh leaderboard
                await this.loadLeaderboard();
                
                // Track game completion
                await db.trackUserActivity('game_completed', {
                    category: this.selectedCategory,
                    gameMode: this.gameMode,
                    score: player1.score,
                    correctAnswers: correctAnswers,
                    totalQuestions: this.currentQuestions.length,
                    userId: this.currentUser.id
                });
            } catch (error) {
                console.error('Error saving game results:', error);
            }
        }
        
        this.showResults();
        this.showScreen('results');
    }

    showResults() {
        const player1 = this.gameSession.player1;
        const player2 = this.gameSession.player2;
        
        // Calculate results
        const totalQuestions = this.currentQuestions.length;
        const player1Correct = player1.answers.filter(a => a.isCorrect).length;
        const player2Correct = player2.answers.filter(a => a.isCorrect).length;
        
        if (this.gameMode === 'single') {
            // Single player results
            const successRate = Math.round((player1Correct / totalQuestions) * 100);
            
            document.getElementById('final-score').innerHTML = `
                <div style="font-size: 2.5rem; margin-bottom: 10px;">${player1.score} نقطة</div>
                <div style="font-size: 1.2rem;">نسبة النجاح: ${successRate}%</div>
            `;
            
            document.getElementById('correct-answers').textContent = player1Correct;
            document.getElementById('incorrect-answers').textContent = totalQuestions - player1Correct;
            document.getElementById('success-rate').textContent = `${successRate}%`;
            
            // Show question review
            this.showQuestionReview(player1.answers);
            
        } else {
            // Multiplayer results
            const winner = player1.score > player2.score ? 'اللاعب الأول' : 
                          player2.score > player1.score ? 'اللاعب الثاني' : 'تعادل';
            
            document.getElementById('final-score').innerHTML = `
                <div style="font-size: 2rem; margin-bottom: 15px;">${winner === 'تعادل' ? 'تعادل!' : `الفائز: ${winner}`}</div>
                <div style="font-size: 1.5rem;">
                    اللاعب الأول: ${player1.score} نقطة<br>
                    اللاعب الثاني: ${player2.score} نقطة
                </div>
            `;
            
            const totalCorrect = player1Correct + player2Correct;
            const totalIncorrect = (totalQuestions * 2) - totalCorrect;
            const overallSuccessRate = Math.round((totalCorrect / (totalQuestions * 2)) * 100);
            
            document.getElementById('correct-answers').textContent = totalCorrect;
            document.getElementById('incorrect-answers').textContent = totalIncorrect;
            document.getElementById('success-rate').textContent = `${overallSuccessRate}%`;
            
            // Show combined question review
            const allAnswers = [...player1.answers, ...player2.answers];
            this.showQuestionReview(allAnswers);
        }
        
        // Check for new achievements
        this.checkAchievements();
    }

    showQuestionReview(answers) {
        const reviewContainer = document.getElementById('questions-review');
        reviewContainer.innerHTML = '';
        
        answers.forEach((answer, index) => {
            const reviewItem = document.createElement('div');
            reviewItem.className = `p-6 rounded-xl shadow-md ${answer.isCorrect ? 'bg-green-50 border-l-4 border-green-500' : 'bg-red-50 border-l-4 border-red-500'}`;
            
            // Calculate points for this question
            const tempCategory = this.selectedCategory;
            let pointsText = '';
            if (answer.isCorrect) {
                const points = this.calculatePoints();
                pointsText = `<div class="text-green-600 font-semibold">➕ ${points} نقطة</div>`;
            } else {
                const deduction = this.calculatePointsDeduction();
                pointsText = `<div class="text-red-600 font-semibold">➖ ${deduction} نقطة</div>`;
            }
            
            // Show original category for mixed questions
            let categoryInfo = '';
            if (this.selectedCategory === 'متنوعة' && answer.originalCategory) {
                categoryInfo = `<div class="text-blue-600 text-sm mb-2"><strong>القسم:</strong> ${answer.originalCategory}</div>`;
            }
            
            reviewItem.innerHTML = `
                <div class="font-bold text-gray-800 mb-3 text-lg">${answer.question}</div>
                ${categoryInfo}
                <div class="mb-2 text-red-600"><strong>إجابتك:</strong> ${answer.selectedAnswer}</div>
                <div class="mb-3 text-green-600"><strong>الإجابة الصحيحة:</strong> ${answer.correctAnswer}</div>
                ${pointsText}
                <div class="text-gray-600 italic border-t pt-3">
                    <strong>التفسير:</strong> ${answer.explanation}
                </div>
            `;
            
            reviewContainer.appendChild(reviewItem);
        });
    }

    filterQuestions(category) {
        const questionCards = document.querySelectorAll('#questions-list > div');
        
        questionCards.forEach(card => {
            const questionCategory = card.querySelector('.text-gray-600').textContent.replace('القسم: ', '');
            
            if (category === '' || questionCategory === category) {
                card.style.display = 'block';
            } else {
                card.style.display = 'none';
            }
        });
    }

    checkAchievements() {
        if (!this.currentUser) return;
        
        const newAchievements = [];
        const player1 = this.gameSession.player1;
        const correctAnswers = player1.answers.filter(a => a.isCorrect).length;
        const successRate = (correctAnswers / this.currentQuestions.length) * 100;
        
        // Updated achievements to match new scoring system
        if (successRate === 100) {
            newAchievements.push({
                id: 'perfect_score',
                name: '🏆 نتيجة مثالية',
                description: 'أجب على جميع الأسئلة بشكل صحيح'
            });
        }
        
        // Updated threshold to match new scoring system (1500+ instead of 1200+)
        if (player1.score >= 1500) {
            newAchievements.push({
                id: 'speed_demon',
                name: '⚡ متفوق في السرعة',
                description: 'احصل على أكثر من 1500 نقطة في جولة واحدة'
            });
        }
        
        // New achievement for reaching scholar level
        if (this.currentUser.total_points >= 1500) {
            newAchievements.push({
                id: 'scholar_level',
                name: '🕌 عالم فقيه',
                description: 'وصلت إلى مستوى عالم فقيه'
            });
        }
        
        // Display new achievements
        if (newAchievements.length > 0) {
            this.showNewAchievements(newAchievements);
        }
    }

    showNewAchievements(achievements) {
        const container = document.getElementById('achievements-earned');
        container.innerHTML = '<h3 class="text-2xl font-bold text-islamic-gold mb-6">🎉 إنجازات جديدة!</h3>';
        
        achievements.forEach(achievement => {
            const achievementEl = document.createElement('div');
            achievementEl.className = 'bg-gradient-to-r from-islamic-gold to-yellow-500 text-white p-4 rounded-xl m-2 inline-block shadow-lg transform animate-bounce';
            achievementEl.innerHTML = `
                <div class="text-lg font-bold">${achievement.name}</div>
                <div class="text-sm opacity-90">${achievement.description}</div>
            `;
            container.appendChild(achievementEl);
        });
    }

    showScreen(screenName) {
        // Hide all screens
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
            screen.classList.add('hidden');
        });
        
        // Show target screen
        const targetScreen = document.getElementById(`${screenName}-screen`);
        targetScreen.classList.remove('hidden');
        targetScreen.classList.add('active');
        this.currentScreen = screenName;
    }
}

// Initialize the game when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.islamicQuiz = new IslamicQuizGame();
});