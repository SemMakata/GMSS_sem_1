let lines = [];
let world;
let letters = []; // Array of letter bodies in physics world

// Physics settings
const SCALE = 30; // pixels per meter (Planck uses meters)
const GRAVITY = { x: 0, y: 10 }; // gravity vector
const FLOOR_THICKNESS = 0.2; // meters
const PROMOTION_DELAY = 3000; // milliseconds - increased delay

// Line width adjustment - now uses scroll/pinch instead of drag
let isDragging = false;
let draggedLineIndex = -1;
let dragStartPos = null;
let originalLineWidth = 6;
let currentLineWidth = 6; // Current width for new lines

// Mobile touch support
let isTouching = false;
let touchStartTime = 0;
let lastTouchPos = null;
let initialPinchDistance = 0;
let isPinching = false;
let pinchCenterX = 0;
let pinchCenterY = 0;

// Width adjustment visual feedback
let showWidthPreview = false;
let widthPreviewX = 0;
let widthPreviewY = 0;
let widthPreviewSize = 6;
let widthPreviewTimer = 0;

// Timer pause system
let timerPausedAt = 0;
let totalPausedTime = 0;

// Letter selection and dragging
let selectedLetter = null;
let isDraggingLetter = false;
let letterDragOffset = { x: 0, y: 0 };
let letterDragHistory = []; // Track recent positions for velocity calculation
let maxDragHistorySize = 5; // Number of recent positions to track

// Shake detection using gyroscope/accelerometer
let lastAcceleration = { x: 0, y: 0, z: 0 };
let shakeThreshold = 15; // Threshold for detecting shake
let shakeDebounce = 0;
let shakeDebounceDelay = 100; // ms between shake detections
// Device motion and shake detection
let deviceOrientationPermission = false;
let lastPermissionRequest = 0;
let isRequestingPermission = false;
const PERMISSION_REQUEST_COOLDOWN = 2000; // 2 seconds cooldown

// Device orientation for gravity control
let deviceOrientationEnabled = true;
let baseGravityStrength = 10;
let currentOrientation = { beta: 0, gamma: 0 }; // beta = front/back tilt, gamma = left/right tilt

// Body pose tracking variables (replacing hand tracking)
let poseTrackingEnabled = false;
let video;
let bodyPose;
let poses = [];
let connections;
let modelReady = false;
let videoReady = false;
let detectionStarted = false;
let fingerTipPosition = null;
let lastFingerPosition = null;
let isFist = false;
let lastFistState = false;
let posePreviewDiv;

// Pose interaction modes
let poseMode = "draw"; // "draw" or "grab" - switch between drawing lines and grabbing letters

// Point creation system - REMOVED (now using still-hand detection)

// Continuous line drawing system (replaces point-to-point)
let isContinuousDrawing = false;
let continuousLine = [];

// Still-hand detection for points and grabbing
let stillHandTimer = 0;
let stillHandPosition = null;
let isCreatingPointOrGrabbing = false;
let STILL_TIME_THRESHOLD = 500; // 500ms (0.5 seconds) instead of 1 second
let STILL_DISTANCE_THRESHOLD = 20; // pixels

// Point-to-point drawing system  
let drawingMode = false; // True when right hand is raised
let currentDrawingPoints = []; // Screen coordinates of points in current session
let lastCreatedPoint = null; // Last point created in session (screen coordinates)

// Preview line while drawing
let previewLine = null; // Current preview line from last point to cursor

// Fast movement detection for throwing
let THROW_SPEED_THRESHOLD = 150; // pixels per frame for throwing

// Variables for pose-based drawing
let isDrawing = false;
let currentLine = [];

// Manual shake intensity (change this to make the manual-shake button stronger)
const MANUAL_SHAKE_INTENSITY = 800; // CRAZY MARACA MODE! 🪇

// Node-based line connection system
let isDraggingFromNode = false;
let dragSourcePoint = null;
let doubleTapTimer = 0;
let doubleTapDelay = 300; // ms

let floorBody;
let promotionScheduledAt = 0;

function setup() {
  createCanvas(windowWidth, windowHeight);
  
  // Create Planck physics world
  world = new planck.World(GRAVITY);
  
  // Create floor as static body
  createFloor();
  
  // Create walls
  createWalls();
  
  // Don't auto-request device motion permissions - wait for user gesture
  // requestDeviceMotionPermission();
  
  // Set up HTML button handlers for iOS compatibility
  setupHTMLButtons();
  
  // Initialize body pose tracking (instead of hand tracking)
  setupBodyPoseTracking();
}

// Create some test letters for demonstration
function createTestLetters() {
  // Create a simple "A" letter
  const letterA = createLetterFromLines([
    { start: { x: 100, y: 200 }, end: { x: 150, y: 100 } },  // Left stroke
    { start: { x: 150, y: 100 }, end: { x: 200, y: 200 } },  // Right stroke
    { start: { x: 125, y: 150 }, end: { x: 175, y: 150 } }   // Cross bar
  ], 150, 150, "A");
  
  // Create a simple "B" letter
  const letterB = createLetterFromLines([
    { start: { x: 300, y: 100 }, end: { x: 300, y: 200 } },  // Vertical line
    { start: { x: 300, y: 100 }, end: { x: 350, y: 100 } },  // Top horizontal
    { start: { x: 350, y: 100 }, end: { x: 350, y: 150 } },  // Top right
    { start: { x: 350, y: 150 }, end: { x: 300, y: 150 } },  // Middle horizontal
    { start: { x: 300, y: 150 }, end: { x: 360, y: 150 } },  // Middle to right
    { start: { x: 360, y: 150 }, end: { x: 360, y: 200 } },  // Bottom right
    { start: { x: 360, y: 200 }, end: { x: 300, y: 200 } }   // Bottom horizontal
  ], 330, 150, "B");
  
  console.log(`Created ${letters.length} test letters for grabbing`);
}

// Create a physics letter from line segments
function createLetterFromLines(lineSegments, centerX, centerY, letterName) {
  // Convert screen coordinates to physics world coordinates
  const worldCenterX = centerX / SCALE;
  const worldCenterY = centerY / SCALE;
  
  // Create a dynamic body for the letter
  const body = world.createBody({
    type: 'dynamic',
    position: { x: worldCenterX, y: worldCenterY },
    angularDamping: 0.5,
    linearDamping: 0.1
  });
  
  // Convert line segments to local coordinates relative to letter center
  const localLines = [];
  
  for (const segment of lineSegments) {
    // Convert to physics world coordinates
    const startX = segment.start.x / SCALE;
    const startY = segment.start.y / SCALE;
    const endX = segment.end.x / SCALE;
    const endY = segment.end.y / SCALE;
    
    // Make coordinates relative to letter center
    const localStart = { 
      x: startX - worldCenterX, 
      y: startY - worldCenterY 
    };
    const localEnd = { 
      x: endX - worldCenterX, 
      y: endY - worldCenterY 
    };
    
    localLines.push({
      start: localStart,
      end: localEnd,
      width: currentLineWidth || 6
    });
    
    // Create a physics fixture for this line segment
    const edge = planck.Edge(localStart, localEnd);
    body.createFixture({
      shape: edge,
      density: 0.1, // Light density for better response
      friction: 0.6,
      restitution: 0.4
    });
  }
  
  // Store letter data
  const letter = {
    body: body,
    localLines: localLines,
    name: letterName || "?"
  };
  
  letters.push(letter);
  
  console.log(`Created letter "${letterName}" with ${localLines.length} line segments`);
  return letter;
}

// Create a simple physics point when left hand stays still
function createPointAtPosition(x, y) {
  console.log(`⭐ Creating point at (${x.toFixed(0)}, ${y.toFixed(0)})`);
  
  // Create a small circular physics body as a point
  const worldX = x / SCALE;
  const worldY = y / SCALE;
  
  const body = world.createBody({
    type: 'dynamic',
    position: { x: worldX, y: worldY },
    angularDamping: 0.5,
    linearDamping: 0.1
  });
  
  // Create a small circle fixture
  const circle = planck.Circle(0.3); // Small radius in physics units
  body.createFixture({
    shape: circle,
    density: 0.1,
    friction: 0.6,
    restitution: 0.4
  });
  
  // Store as a simple letter-like object
  const pointLetter = {
    body: body,
    localLines: [], // Empty for points
    name: "●",
    isPoint: true
  };
  
  letters.push(pointLetter);
  
  console.log(`✨ Created physics point`);
  return pointLetter;
}

// Create a point as part of the current drawing session (like drag drawing)
function createPointInDrawingSession(x, y) {
  console.log(`⭐ Creating drawing session point at (${x.toFixed(0)}, ${y.toFixed(0)})`);
  
  // Store point in screen coordinates (like drag drawing system)
  const screenPoint = { x: x, y: y };
  
  // Add to current drawing session
  currentDrawingPoints.push(screenPoint);
  
  // Create line to previous point if exists (add to lines array, not physics)
  if (lastCreatedPoint) {
    const lineObj = {
      a: { x: lastCreatedPoint.x, y: lastCreatedPoint.y },
      b: { x: x, y: y },
      width: 20 // Fixed 20px width for pose drawing
    };
    
    lines.push(lineObj);
    console.log(`🔗 Added line segment to drawing (${lines.length} total lines)`);
  }
  
  // Update last created point
  lastCreatedPoint = { x: x, y: y };
  
  console.log(`✨ Added point to drawing session (${currentDrawingPoints.length} points, ${lines.length} lines)`);
  return true;
}

// Create a complete object from all points in the current drawing session
// Note: This function is now mainly for compatibility - the promotion system handles conversion
function createObjectFromPoints() {
  if (currentDrawingPoints.length === 0 && lines.length === 0) return;
  
  console.log(`🎨 Drawing session data cleared - promotion system will handle physics conversion`);
  
  // Just clear the session tracking - let promotion system handle the rest
  currentDrawingPoints = [];
  lastCreatedPoint = null;
}

// Start grabbing a letter by holding still on it
function startGrabbingLetter(letter, x, y) {
  selectedLetter = letter;
  isDraggingLetter = true;
  poseMode = "grab";
  
  // Calculate offset from letter center for smooth dragging
  const pos = letter.body.getPosition();
  letterDragOffset.x = x - (pos.x * SCALE);
  letterDragOffset.y = y - (pos.y * SCALE);
  
  // Initialize drag history for velocity tracking
  letterDragHistory = [{ x: x, y: y, time: millis() }];
  
  // Make the body kinematic (moveable but not affected by physics)
  letter.body.setType('kinematic');
  
  console.log(`🎯 Started grabbing letter "${letter.name}" at (${pos.x * SCALE}, ${pos.y * SCALE})`);
}

// Set up HTML button handlers for iOS device motion compatibility
function setupHTMLButtons() {
  const gyroButton = document.getElementById('gyroButton');
  const shakeButton = document.getElementById('shakeButton');
  
  if (gyroButton) {
    // Add both click and touchend handlers for better mobile support
    const handleGyroButton = function(e) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      
      console.log("HTML Button: Gyro button activated");
      
      // MUST call requestPermission directly in this handler for iOS
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        console.log("Requesting iOS device motion permission...");
        
        DeviceMotionEvent.requestPermission()
          .then(permissionState => {
            console.log("Permission result:", permissionState);
            if (permissionState === 'granted') {
              setupShakeDetection();
              deviceOrientationPermission = true;
              gyroButton.textContent = 'GYRO ON';
              gyroButton.style.background = 'rgba(0,200,0,0.9)';
              console.log("✅ Device motion permission granted!");
            } else {
              deviceOrientationPermission = false;
              gyroButton.textContent = 'GYRO OFF';
              gyroButton.style.background = 'rgba(200,0,0,0.9)';
              console.log("❌ Device motion permission denied");
            }
          })
          .catch(error => {
            deviceOrientationPermission = false;
            gyroButton.textContent = 'GYRO OFF';
            gyroButton.style.background = 'rgba(200,0,0,0.9)';
            console.error("❌ Error requesting permission:", error);
          });
      } else {
        // Non-iOS or older browsers
        setupShakeDetection();
        deviceOrientationPermission = true;
        gyroButton.textContent = 'GYRO ON';
        gyroButton.style.background = 'rgba(0,200,0,0.9)';
        console.log("✅ Device motion available without permission");
      }
    };
    
    gyroButton.addEventListener('click', handleGyroButton);
    gyroButton.addEventListener('touchend', handleGyroButton);
  }
  
  if (shakeButton) {
    const handleShakeButton = function(e) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      
      console.log("HTML Button: Manual shake triggered");
      applyShakeForces(MANUAL_SHAKE_INTENSITY);
      shakeDebounce = millis();
    };
    
    shakeButton.addEventListener('click', handleShakeButton);
    shakeButton.addEventListener('touchend', handleShakeButton);
  }
}

// Setup body pose tracking with ml5.js
function setupBodyPoseTracking() {
  const webcamButton = document.getElementById('webcamButton');
  
  if (webcamButton) {
    const handleWebcamButton = function(e) {
      e.preventDefault();
      e.stopPropagation();
      
      if (!poseTrackingEnabled) {
        startBodyPoseTracking();
      } else {
        stopBodyPoseTracking();
      }
    };
    
    webcamButton.addEventListener('click', handleWebcamButton);
    webcamButton.addEventListener('touchend', handleWebcamButton);
  }
}

// Start body pose tracking
function startBodyPoseTracking() {
  try {
    console.log("� Starting body pose tracking...");
    
    // Load the bodyPose model
    console.log("🤖 Loading body pose model...");
    bodyPose = ml5.bodyPose('MoveNet', modelLoaded);
    
    // Create video capture
    console.log("📹 Creating video capture...");
    video = createCapture(VIDEO, videoLoaded);
    video.hide();
    
    if (video && video.elt) {
      video.elt.addEventListener('loadeddata', () => {
        console.log("📹 Video data loaded via event listener");
        videoReady = true;
        tryStartDetection();
        
        // Show the preview window
        posePreviewDiv = document.getElementById('posePreview');
        if (posePreviewDiv) {
          posePreviewDiv.style.display = 'block';
          console.log("👁️ Preview window shown");
        }
      }, { once: true });
    }

// Video loaded callback (alternative method)
function videoLoaded() {
  console.log("📹 Video loaded via p5.js callback");
  videoReady = true;
  
  // Show the preview window
  posePreviewDiv = document.getElementById('posePreview');
  if (posePreviewDiv) {
    posePreviewDiv.style.display = 'block';
    console.log("👁️ Preview window shown");
  }
  
  tryStartDetection();
}
    
    poseTrackingEnabled = true;
    document.getElementById('webcamButton').innerText = 'POSE ON';
    document.getElementById('webcamButton').style.background = 'rgba(0,200,0,0.9)';
    console.log("✅ Body pose tracking started!");
    
  } catch (error) {
    console.error("Error starting body pose tracking:", error);
  }
}

// Stop body pose tracking
function stopBodyPoseTracking() {
  if (video && video.elt) {
    video.elt.srcObject?.getTracks().forEach(track => track.stop());
    video.remove();
    video = null;
  }
  
  // Hide the preview window
  posePreviewDiv = document.getElementById('posePreview');
  if (posePreviewDiv) {
    posePreviewDiv.style.display = 'none';
  }
  
  poseTrackingEnabled = false;
  modelReady = false;
  videoReady = false;
  detectionStarted = false;
  poses = [];
  fingerTipPosition = null;
  
  document.getElementById('webcamButton').innerText = 'POSE OFF';
  document.getElementById('webcamButton').style.background = 'rgba(0,150,0,0.9)';
  console.log("📹 Body pose tracking stopped");
}

// Model loaded callback
function modelLoaded() {
  console.log("🤖 Body pose model loaded successfully!");
  modelReady = true;
  tryStartDetection();
}

// Try to start pose detection
function tryStartDetection() {
  console.log(`🔄 tryStartDetection called - modelReady:${modelReady}, videoReady:${videoReady}, detectionStarted:${detectionStarted}`);
  
  if (detectionStarted) {
    console.log("⚠️ Detection already started");
    return;
  }
  
  if (!(modelReady && video && video.elt && videoReady)) {
    console.log("❌ Not ready yet:", {
      modelReady,
      hasVideo: !!video,
      hasVideoElement: !!(video && video.elt),
      videoReady
    });
    return;
  }

  console.log("🔍 Starting pose detection...");
  
  try {
    // Connect p5.js video to HTML video element for preview
    const htmlVideo = document.getElementById('webcamVideo');
    if (htmlVideo && video.elt && video.elt.srcObject) {
      htmlVideo.srcObject = video.elt.srcObject;
      console.log("📺 Connected video stream to preview");
    }

    // Get the skeleton connection information
    connections = bodyPose.getSkeleton();
    console.log("🦴 Got skeleton connections:", connections ? connections.length : 'none');
    
    // Use the underlying HTMLVideoElement for compatibility
    bodyPose.detectStart(video.elt, gotPoses);
    detectionStarted = true;
    console.log("✅ Pose detection started successfully!");
  } catch (error) {
    console.error("❌ Error starting pose detection:", error);
  }
}

// Callback function for when bodyPose outputs data
// Frame throttling for pose processing
let lastPoseProcessTime = 0;
const POSE_PROCESS_INTERVAL = 100; // Process every 100ms (10fps instead of 20fps)

function gotPoses(results) {
  poses = results;
  
  // Throttle pose processing for better performance
  const now = millis();
  if (now - lastPoseProcessTime < POSE_PROCESS_INTERVAL) {
    return; // Skip this frame
  }
  lastPoseProcessTime = now;
  
  // Debug logging (very infrequent)
  if (now % 10000 < 50) { // Log every ~10 seconds
    console.log(`📊 Pose detection: ${poses.length} poses found`);
  }
  
  if (poses.length > 0) {
    const pose = poses[0];
    
    // Get both wrists for two-hand control
    const leftWrist = pose.keypoints[9];   // Left wrist (cursor position)
    const rightWrist = pose.keypoints[10]; // Right wrist (draw/hold control)
    
    // Use LEFT hand for cursor positioning, point creation, and grabbing
    if (leftWrist && leftWrist.confidence > 0.3) {
      // Transform from video coordinates to canvas coordinates
      const normalizedX = leftWrist.x / video.width;
      const normalizedY = leftWrist.y / video.height;
      
      const x = (1 - normalizedX) * width;  // Flip X for mirror effect
      const y = normalizedY * height;       // Direct Y mapping
      
      lastFingerPosition = fingerTipPosition;
      fingerTipPosition = { x, y };
      
      // Handle existing letter dragging with fast movement throwing
      if (isDraggingLetter && selectedLetter && lastFingerPosition) {
        // Move letter to follow cursor position (minus offset)
        const targetX = (x - letterDragOffset.x) / SCALE;
        const targetY = (y - letterDragOffset.y) / SCALE;
        
        selectedLetter.body.setPosition({ x: targetX, y: targetY });
        
        // Update drag history for velocity calculation
        letterDragHistory.push({ x: x, y: y, time: millis() });
        
        // Keep only recent history (last 10 frames)
        if (letterDragHistory.length > 10) {
          letterDragHistory.shift();
        }
        
        // Check for fast movement to throw
        const moveDistance = dist(x, y, lastFingerPosition.x, lastFingerPosition.y);
        if (moveDistance > THROW_SPEED_THRESHOLD) {
          // Fast movement detected - throw the letter
          if (letterDragHistory.length >= 2) {
            const recent = letterDragHistory[letterDragHistory.length - 1];
            const earlier = letterDragHistory[Math.max(0, letterDragHistory.length - 5)];
            const deltaTime = (recent.time - earlier.time) / 1000.0;
            
            if (deltaTime > 0) {
              const velocityX = (recent.x - earlier.x) / deltaTime / SCALE;
              const velocityY = (recent.y - earlier.y) / deltaTime / SCALE;
              
              const throwPower = 0.4; // Increased for better throwing
              selectedLetter.body.setLinearVelocity({ 
                x: velocityX * throwPower, 
                y: velocityY * throwPower 
              });
              
              console.log(`🚀 Threw letter with fast movement! Speed: ${moveDistance.toFixed(1)}px`);
            }
          }
          
          // Release the letter
          selectedLetter.body.setType('dynamic');
          isDraggingLetter = false;
          selectedLetter = null;
          letterDragHistory = [];
          stillHandTimer = 0; // Reset still timer
          stillHandPosition = null;
        }
      }
      
      // Handle still-hand detection for point creation (when drawing) or grabbing (when not drawing)
      if (!isDraggingLetter) {
        if (stillHandPosition) {
          const stillDistance = dist(x, y, stillHandPosition.x, stillHandPosition.y);
          
          if (stillDistance < STILL_DISTANCE_THRESHOLD) {
            // Hand is staying still
            
            // In idle mode, only start timer if hovering over an object
            if (!drawingMode) {
              const letterAtPosition = getClickedLetter(x, y);
              if (!letterAtPosition) {
                // Not hovering over object in idle mode - reset timer
                stillHandTimer = 0;
                stillHandPosition = { x, y }; // Update position for next frame
                return; // Skip timer logic
              }
            }
            
            // Start or continue timer
            if (stillHandTimer === 0) {
              stillHandTimer = millis(); // Start timing
            }
            
            const stillDuration = millis() - stillHandTimer;
            
            if (stillDuration > STILL_TIME_THRESHOLD && !isCreatingPointOrGrabbing) {
              isCreatingPointOrGrabbing = true;
              
              if (drawingMode) {
                // Create a point in the current drawing session
                createPointInDrawingSession(x, y);
                console.log("⭐ Created drawing point by holding still");
                
                // Reset the still-hand detection to prevent immediate re-triggering
                stillHandTimer = 0;
                stillHandPosition = { x: x + 150, y: y + 150 }; // Move position further away
                isCreatingPointOrGrabbing = true; // Keep this true longer
                
                // Timeout to prevent getting stuck (reduced for 500ms detection)
                setTimeout(() => { 
                  isCreatingPointOrGrabbing = false;
                  stillHandPosition = null; // Reset position completely
                }, 1000); // 1 second timeout
              } else {
                // In idle mode - only grab if there's an object at this position
                const letterAtPosition = getClickedLetter(x, y);
                
                if (letterAtPosition) {
                  startGrabbingLetter(letterAtPosition, x, y);
                  console.log("🎯 Grabbed letter by holding still");
                  
                  // Reset still-hand detection after successful grab
                  stillHandTimer = 0;
                  stillHandPosition = { x: x + 150, y: y + 150 }; // Move position further away
                  isCreatingPointOrGrabbing = true;
                  
                  // Timeout for grabbing (increased to 1.5 seconds)
                  setTimeout(() => { 
                    isCreatingPointOrGrabbing = false;
                    stillHandPosition = null;
                  }, 1500);
                } else {
                  // No object found - reset immediately without any action
                  console.log("❌ No object to grab - ignoring still hand in idle mode");
                  stillHandTimer = 0;
                  stillHandPosition = null;
                  isCreatingPointOrGrabbing = false;
                }
              }
              
              stillHandTimer = 0; // Reset timer
              
              // Prevent immediate re-action
              setTimeout(() => { isCreatingPointOrGrabbing = false; }, 1000);
            }
          } else {
            // Hand moved - reset timer
            stillHandTimer = 0;
            isCreatingPointOrGrabbing = false;
          }
        }
        
        // Update still position for next frame
        stillHandPosition = { x, y };
      }
      
      // Debug logging (very infrequent)
      if (millis() % 10000 < 50) {
        const stillTime = stillHandTimer > 0 ? (millis() - stillHandTimer) : 0;
        console.log(`👈 Left wrist: (${x.toFixed(0)}, ${y.toFixed(0)}) drawing=${drawingMode} dragging=${isDraggingLetter} still=${stillTime.toFixed(0)}ms`);
      }
    }
    
    // Use RIGHT hand for draw control only
    if (rightWrist && rightWrist.confidence > 0.3) {
      const rightShoulder = pose.keypoints[6]; // Right shoulder instead of elbow
      
      lastFistState = isFist;
      
      if (rightShoulder && rightShoulder.confidence > 0.3) {
        // Simple gesture: hand raised above shoulder = draw mode
        const wristY = (rightWrist.y / video.height) * height;
        const shoulderY = (rightShoulder.y / video.height) * height;
        
        // Hand raised above shoulder = draw mode, below shoulder = idle
        const newDrawingMode = wristY < (shoulderY - 50); // Increased threshold for shoulder
        
        // Detect mode changes
        if (newDrawingMode && !drawingMode) {
          // Start drawing session
          drawingMode = true;
          currentDrawingPoints = [];
          lastCreatedPoint = null;
          promotionScheduledAt = 0; // Reset promotion timer when starting drawing
          console.log("🖊️ Started drawing session - raise hand above shoulder and hold still to create points");
        } else if (!newDrawingMode && drawingMode) {
          // End drawing session - just clear session data, don't trigger physics yet
          drawingMode = false;
          if (currentDrawingPoints.length > 0) {
            // Start the promotion timer like drag drawing does
            if (lines.length > 0) {
              promotionScheduledAt = millis() + PROMOTION_DELAY;
              console.log(`✅ Finished drawing session - ${lines.length} lines will be promoted to physics in 3 seconds`);
            }
          }
          currentDrawingPoints = [];
          lastCreatedPoint = null;
        }
        
        isFist = newDrawingMode;
        poseMode = newDrawingMode ? "draw" : "idle";
        
        // Debug logging (very infrequent)
        if (millis() % 10000 < 50) {
          console.log(`👉 Right hand: drawing=${drawingMode} wrist=${wristY.toFixed(0)}, shoulder=${shoulderY.toFixed(0)}`);
        }
        
        // Handle drawing with two-hand system
        handleTwoHandDrawing();
      }
    }
  }
}

// Handle drawing with two-hand pose tracking system
function handleTwoHandDrawing() {
  if (!fingerTipPosition) return;
  
  if (poseMode === "draw") {
    handlePoseDrawing();
  } else if (poseMode === "grab") {
    handlePoseLetterGrabbing();
  }
}

// Handle pose-based line drawing (simplified - continuous drawing handled in gotPoses)
function handlePoseDrawing() {
  // Continuous drawing is now handled directly in gotPoses function
  // This function is kept for compatibility but most logic moved to gotPoses
}

// Handle pose-based letter grabbing and moving
function handlePoseLetterGrabbing() {
  if (!fingerTipPosition) return;
  
  // Right hand controls grab state
  if (isFist && !lastFistState) {
    // Just raised hand - try to grab a letter
    console.log("👊 Right hand raised - TRY TO GRAB LETTER");
    if (!isDraggingLetter) {
      const grabbedLetter = getClickedLetter(fingerTipPosition.x, fingerTipPosition.y);
      if (grabbedLetter) {
        selectedLetter = grabbedLetter;
        isDraggingLetter = true;
        
        // Calculate offset from letter center for smooth dragging
        const pos = grabbedLetter.body.getPosition();
        letterDragOffset.x = fingerTipPosition.x - (pos.x * SCALE);
        letterDragOffset.y = fingerTipPosition.y - (pos.y * SCALE);
        
        // Initialize drag history for velocity tracking
        letterDragHistory = [{ x: fingerTipPosition.x, y: fingerTipPosition.y, time: millis() }];
        
        // Make the body kinematic (moveable but not affected by physics)
        grabbedLetter.body.setType('kinematic');
        
        console.log(`🎯 Grabbed letter at (${pos.x * SCALE}, ${pos.y * SCALE})`);
      } else {
        console.log("❌ No letter found at cursor position");
      }
    }
  }
  
  if (!isFist && lastFistState) {
    // Just lowered hand - release letter
    console.log("✋ Right hand lowered - RELEASE LETTER");
    if (isDraggingLetter && selectedLetter) {
      // Calculate throwing velocity from drag history
      if (letterDragHistory.length >= 2) {
        const recent = letterDragHistory[letterDragHistory.length - 1];
        const earlier = letterDragHistory[Math.max(0, letterDragHistory.length - 5)]; // Look back 5 frames
        const deltaTime = (recent.time - earlier.time) / 1000.0; // Convert to seconds
        
        if (deltaTime > 0) {
          const velocityX = (recent.x - earlier.x) / deltaTime / SCALE; // Physics world units per second
          const velocityY = (recent.y - earlier.y) / deltaTime / SCALE;
          
          // Apply throwing velocity with some dampening
          const throwPower = 0.3; // Adjust for desired throwing strength
          selectedLetter.body.setLinearVelocity({ 
            x: velocityX * throwPower, 
            y: velocityY * throwPower 
          });
          
          console.log(`🚀 Threw letter with velocity: (${velocityX.toFixed(1)}, ${velocityY.toFixed(1)})`);
        }
      }
      
      // Make the body dynamic again (affected by physics)
      selectedLetter.body.setType('dynamic');
      
      isDraggingLetter = false;
      selectedLetter = null;
      letterDragHistory = [];
    }
  }
  
  // Continue dragging if right hand is raised
  if (isFist && isDraggingLetter && selectedLetter) {
    // Move letter to follow cursor position (minus offset)
    const targetX = (fingerTipPosition.x - letterDragOffset.x) / SCALE;
    const targetY = (fingerTipPosition.y - letterDragOffset.y) / SCALE;
    
    selectedLetter.body.setPosition({ x: targetX, y: targetY });
    
    // Update drag history for velocity calculation
    letterDragHistory.push({ x: fingerTipPosition.x, y: fingerTipPosition.y, time: millis() });
    
    // Keep only recent history (last 10 frames)
    if (letterDragHistory.length > 10) {
      letterDragHistory.shift();
    }
  }
}

// Handle drawing with pose tracking (legacy - keeping for compatibility)
function handlePoseDrawing() {
  if (!fingerTipPosition) return;
  
  // If hand is raised high (fist gesture), create a point
  if (isFist && !lastFistState) {
    console.log("� Hand raised - creating point");
    addLinePoint(fingerTipPosition.x, fingerTipPosition.y);
    return;
  }
  
  // If hand is at normal level, draw lines
  if (!isFist && lastFingerPosition) {
    // Check if wrist moved significantly
    const distance = dist(fingerTipPosition.x, fingerTipPosition.y, 
                         lastFingerPosition.x, lastFingerPosition.y);
    
    if (distance > 3) { // Reduced threshold for smoother lines
      if (!isDrawing) {
        // Start new line
        isDrawing = true;
        currentLine = [];
        addLinePoint(fingerTipPosition.x, fingerTipPosition.y);
      } else {
        // Continue current line
        addLinePoint(fingerTipPosition.x, fingerTipPosition.y);
      }
    }
  }
  
  // If hand stopped moving, end line
  if (!isFist && isDrawing && lastFingerPosition) {
    const distance = dist(fingerTipPosition.x, fingerTipPosition.y, 
                         lastFingerPosition.x, lastFingerPosition.y);
    if (distance < 2) { // Very small movement = stop
      finishLine();
    }
  }
}

// Request permission for device motion (iOS 13+)
function requestDeviceMotionPermission() {
  // Prevent rapid successive requests
  const now = millis();
  if (now - lastPermissionRequest < PERMISSION_REQUEST_COOLDOWN) {
    console.log("⏳ Permission request cooldown active, please wait...");
    return;
  }
  lastPermissionRequest = now;
  
  console.log("Current URL:", window.location.href);
  console.log("Is HTTPS:", window.location.protocol === 'https:');
  
  // Ensure we're in a secure context
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
    console.error("Device motion requires HTTPS");
    showPermissionError("Device motion requires HTTPS. Please use https:// URL.");
    return;
  }
  
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    // iOS 13+ requires explicit permission
    console.log("Requesting device motion permission for iOS...");
    isRequestingPermission = true;
    
    // Make sure we're calling this synchronously in the user gesture context
    const permissionPromise = DeviceMotionEvent.requestPermission();
    
    permissionPromise
      .then(permissionState => {
        isRequestingPermission = false;
        console.log("Permission state:", permissionState);
        if (permissionState === 'granted') {
          setupShakeDetection();
          deviceOrientationPermission = true;
          console.log("✅ Device motion permission granted");
        } else {
          console.log("❌ Device motion permission denied:", permissionState);
          deviceOrientationPermission = false;
          showPermissionError("Device motion permission was denied. Tap the button again to retry.");
        }
      })
      .catch(error => {
        isRequestingPermission = false;
        console.error("❌ Error requesting device motion permission:", error);
        deviceOrientationPermission = false;
        showPermissionError("Permission request failed. Make sure you're using a secure connection and try again.");
      });
  } else if (typeof DeviceMotionEvent !== 'undefined') {
    // Android and older iOS - no permission needed
    console.log("Device motion available, setting up without permission...");
    setupShakeDetection();
    deviceOrientationPermission = true;
    console.log("✅ Device motion available without permission request");
    
    // Test if events are actually firing
    setTimeout(() => {
      if (lastAcceleration.x === 0 && lastAcceleration.y === 0 && lastAcceleration.z === 0) {
        console.warn("⚠️ Device motion events may not be working - no acceleration data received");
        showPermissionError("Device motion may not work. Try the manual shake button.");
      }
    }, 3000);
  } else {
    console.log("❌ Device motion not supported");
    deviceOrientationPermission = false;
    showPermissionError("Device motion not supported on this device/browser.");
  }
}

// Show permission error message
function showPermissionError(message) {
  console.error("Permission error:", message);
  // You could also show this in the UI
}

// Setup shake detection and gravity orientation using device motion
function setupShakeDetection() {
  window.addEventListener('devicemotion', handleDeviceMotion);
  
  // Also add device orientation for gravity control
  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', handleDeviceOrientation);
    console.log("Device orientation gravity control enabled");
  }
  
  console.log("Shake detection enabled");
}

// Handle device motion events for shake detection
function handleDeviceMotion(event) {
  if (!event.accelerationIncludingGravity) return;
  
  const acceleration = event.accelerationIncludingGravity;
  const currentTime = millis();
  
  // Skip if we're in debounce period
  if (currentTime - shakeDebounce < shakeDebounceDelay) return;
  
  // Calculate acceleration magnitude change
  const deltaX = Math.abs(acceleration.x - lastAcceleration.x);
  const deltaY = Math.abs(acceleration.y - lastAcceleration.y);
  const deltaZ = Math.abs(acceleration.z - lastAcceleration.z);
  
  const totalDelta = deltaX + deltaY + deltaZ;
  
  // Detect shake
  if (totalDelta > shakeThreshold) {
    console.log("Shake detected! Magnitude:", totalDelta.toFixed(2));
    applyShakeForces(totalDelta);
    shakeDebounce = currentTime;
  }
  
  // Update last acceleration
  lastAcceleration = {
    x: acceleration.x,
    y: acceleration.y,
    z: acceleration.z
  };
}

// Handle device orientation events for gravity control
function handleDeviceOrientation(event) {
  if (!deviceOrientationEnabled) return;
  
  // Get orientation angles (in degrees)
  let beta = event.beta;   // front-to-back tilt (-180 to 180)
  let gamma = event.gamma; // left-to-right tilt (-90 to 90)
  
  if (beta !== null && gamma !== null) {
    currentOrientation.beta = beta;
    currentOrientation.gamma = gamma;
    
    // Simple gravity calculation that works with all orientations
    // Normalize angles to -1 to 1 range
    const normalizedBeta = Math.max(-1, Math.min(1, beta / 90));   // Clamp to -1,1
    const normalizedGamma = Math.max(-1, Math.min(1, gamma / 90)); // Clamp to -1,1
    
    // Calculate gravity components
    const gravityX = normalizedGamma * baseGravityStrength;
    const gravityY = Math.abs(normalizedBeta) * baseGravityStrength + 5; // Always some downward pull
    
    // Apply gravity direction based on beta (flip Y when upside down)
    const finalGravityY = normalizedBeta >= 0 ? gravityY : -gravityY;
    
    // Update world gravity
    world.setGravity({ x: gravityX, y: finalGravityY });
    
    // Optional: log for debugging
    if (millis() % 2000 < 50) { // Log every ~2 seconds
      console.log(`🌍 Gravity: beta=${beta.toFixed(1)}°, gamma=${gamma.toFixed(1)}°, gravity=(${gravityX.toFixed(1)}, ${finalGravityY.toFixed(1)})`);
    }
  }
}

// Apply shake forces to all letters in the physics world
function applyShakeForces(shakeIntensity) {
  console.log("applyShakeForces called with intensity:", shakeIntensity);
  console.log("Number of letters available:", letters.length);
  
  if (letters.length === 0) {
    console.log("No letters to shake - create some letters first!");
    return;
  }
  
  // Remove the force cap - let it go WILD! 🪇
  const forceScale = shakeIntensity * 10; // Increased multiplier for crazy effect
  
  let forcesApplied = 0;
  
  for (const letter of letters) {
    if (!letter.body || !letter.body.isActive()) {
      console.log("Skipping inactive letter body");
      continue;
    }
    
    // Apply random forces in different directions
    const forceX = random(-forceScale, forceScale);
    const forceY = random(-forceScale * 0.8, forceScale * 0.6); // More dramatic vertical range
    
    console.log("Applying CRAZY force to letter:", forceX.toFixed(2), forceY.toFixed(2));
    
    // Use much stronger impulses for immediate maraca effect
    const impulseX = forceX * 0.1; // 10x stronger impulse
    const impulseY = forceY * 0.1;
    letter.body.applyLinearImpulse({ x: impulseX, y: impulseY }, letter.body.getWorldCenter());
    
    // Add dramatic spinning
    const torque = random(-forceScale * 0.5, forceScale * 0.5); // Much more spinning
    letter.body.applyTorque(torque);
    
    // Also apply continuous force for sustained chaos
    letter.body.applyForce({ x: forceX, y: forceY }, letter.body.getWorldCenter());
    
    forcesApplied++;
  }
  
  console.log("Applied MARACA SHAKE to", forcesApplied, "letters with intensity", forceScale.toFixed(2));
}

function createFloor() {
  const floorY = height / SCALE; // Position at very bottom of screen
  
  floorBody = world.createBody({
    type: 'static',
    position: { x: width / (2 * SCALE), y: floorY }
  });
  
  floorBody.createFixture({
    shape: planck.Box(width / (2 * SCALE), FLOOR_THICKNESS / 2),
    friction: 0.7,
    restitution: 0.3
  });
}

function createWalls() {
  const wallThickness = 0.1;
  
  // Left wall
  const leftWall = world.createBody({
    type: 'static',
    position: { x: -wallThickness/2, y: height / (2 * SCALE) }
  });
  leftWall.createFixture({
    shape: planck.Box(wallThickness/2, height / (2 * SCALE)),
    friction: 0.5,
    restitution: 0.4
  });
  
  // Right wall
  const rightWall = world.createBody({
    type: 'static',
    position: { x: width/SCALE + wallThickness/2, y: height / (2 * SCALE) }
  });
  rightWall.createFixture({
    shape: planck.Box(wallThickness/2, height / (2 * SCALE)),
    friction: 0.5,
    restitution: 0.4
  });
  
  // Top wall (ceiling)
  const topWall = world.createBody({
    type: 'static',
    position: { x: width / (2 * SCALE), y: -wallThickness/2 }
  });
  topWall.createFixture({
    shape: planck.Box(width / (2 * SCALE), wallThickness/2),
    friction: 0.5,
    restitution: 0.4
  });
}

function makePoint(x, y) {
  return { x, y };
}

function getOrCreatePoint(x, y) {
  const SNAP_DIST = 12;
  for (const p of getAllPoints(lines)) {
    const dx = p.x - x;
    const dy = p.y - y;
    if (dx * dx + dy * dy <= SNAP_DIST * SNAP_DIST) {
      return p;
    }
  }
  return makePoint(x, y);
}

function getAllPoints(lines) {
  const points = [];
  for (const line of lines) {
    if (!points.includes(line.a)) points.push(line.a);
    if (!points.includes(line.b)) points.push(line.b);
  }
  return points;
}

// Function to find which letter is clicked
function getClickedLetter(x, y) {
  for (let i = letters.length - 1; i >= 0; i--) {
    const letter = letters[i];
    if (!letter.body || !letter.body.isActive()) continue;
    
    const pos = letter.body.getPosition();
    const angle = letter.body.getAngle();
    
    // Check if click is within letter's bounding box
    const letterX = pos.x * SCALE;
    const letterY = pos.y * SCALE;
    
    // Simple distance-based detection for now
    // Get bounding box of all lines in the letter
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    
    for (const localLine of letter.localLines) {
      const startX = localLine.start.x * SCALE;
      const startY = localLine.start.y * SCALE;
      const endX = localLine.end.x * SCALE;
      const endY = localLine.end.y * SCALE;
      
      minX = Math.min(minX, startX, endX);
      maxX = Math.max(maxX, startX, endX);
      minY = Math.min(minY, startY, endY);
      maxY = Math.max(maxY, startY, endY);
    }
    
    // Transform click point relative to letter position and rotation
    const dx = x - letterX;
    const dy = y - letterY;
    const rotatedX = dx * Math.cos(-angle) - dy * Math.sin(-angle);
    const rotatedY = dx * Math.sin(-angle) + dy * Math.cos(-angle);
    
    // Add some padding for easier selection
    const padding = 20;
    if (rotatedX >= minX - padding && rotatedX <= maxX + padding &&
        rotatedY >= minY - padding && rotatedY <= maxY + padding) {
      return letter;
    }
  }
  return null;
}

// Function to calculate throw velocity from drag history
function calculateThrowVelocity() {
  if (letterDragHistory.length < 2) {
    return { x: 0, y: 0 };
  }
  
  // Use the last few positions to calculate average velocity
  const recent = letterDragHistory.slice(-3); // Use last 3 positions
  if (recent.length < 2) {
    return { x: 0, y: 0 };
  }
  
  // Calculate velocity between first and last recent positions
  const first = recent[0];
  const last = recent[recent.length - 1];
  const deltaTime = Math.max(1, last.time - first.time); // Avoid division by zero
  
  // Convert from pixels per millisecond to physics units per second
  const velocityX = ((last.x - first.x) / deltaTime) * (1000 / SCALE);
  const velocityY = ((last.y - first.y) / deltaTime) * (1000 / SCALE);
  
  // Apply some scaling factor for more natural feel
  const throwScale = 0.5; // Adjust this to make throwing feel right
  
  return { 
    x: velocityX * throwScale, 
    y: velocityY * throwScale 
  };
}

function draw() {
  background(220, 220, 240);
  
  // Step physics simulation (reduced for performance)
  world.step(1/30, 6, 2); // 30fps physics, fewer iterations
  
  // Draw floor - HIDDEN (physics still active)
  // fill(60);
  // noStroke();
  // const floorPos = floorBody.getPosition();
  // const floorY = (floorPos.y - FLOOR_THICKNESS/2) * SCALE;
  // rect(0, floorY, width, height - floorY);
  
  // Draw current drawing lines with high visibility
  for (let i = 0; i < lines.length; i++) {
    const lineObj = lines[i];
    
    // Draw the line itself with its specific width
    stroke(255, 0, 0); // Bright red
    strokeWeight(lineObj.width || originalLineWidth);   // Use line's width or default
    noFill();
    line(lineObj.a.x, lineObj.a.y, lineObj.b.x, lineObj.b.y);
    
    // Draw endpoints as circles (larger for mobile)
    fill(255, 100, 100);
    noStroke();
    ellipse(lineObj.a.x, lineObj.a.y, 12); // Increased from 8
    ellipse(lineObj.b.x, lineObj.b.y, 12);
  }
  
  // Draw current drawing session points (orange circles)
  if (drawingMode && currentDrawingPoints.length > 0) {
    fill(255, 150, 0, 200);  // Orange for drawing session points
    noStroke();
    
    for (let point of currentDrawingPoints) {
      ellipse(point.x, point.y, 16);  // Slightly larger than line endpoints
    }
  }
  
  // Draw continuous line being drawn in real-time
  if (isContinuousDrawing && continuousLine && continuousLine.length > 1) {
    stroke(0, 255, 0, 200);  // Bright green for continuous drawing
    strokeWeight(currentLineWidth);
    noFill();
    
    // Draw straight line segments between consecutive points
    for (let i = 0; i < continuousLine.length - 1; i++) {
      line(continuousLine[i].x, continuousLine[i].y, continuousLine[i + 1].x, continuousLine[i + 1].y);
    }
    
    // Draw start point
    fill(0, 255, 0, 150);
    noStroke();
    ellipse(continuousLine[0].x, continuousLine[0].y, 12);
    
    // Draw current endpoint
    if (fingerTipPosition) {
      fill(0, 255, 0, 200);
      noStroke();
      ellipse(fingerTipPosition.x, fingerTipPosition.y, 15);
    }
  }
  
  // Draw node connection preview (but not during pinch)
  if (isDraggingFromNode && dragSourcePoint && !isPinching && touches.length < 2) {
    // Highlight source point
    fill(0, 255, 100);
    noStroke();
    ellipse(dragSourcePoint.x, dragSourcePoint.y, 25);
    
    // Draw connection line to mouse with current width
    stroke(0, 255, 100, 200);
    strokeWeight(currentLineWidth);
    line(dragSourcePoint.x, dragSourcePoint.y, mouseX, mouseY);
    
    // Check if hovering over another endpoint
    const hoverEndpoint = getClickedEndpoint(mouseX, mouseY);
    if (hoverEndpoint && hoverEndpoint.point !== dragSourcePoint) {
      fill(0, 255, 255);
      noStroke();
      ellipse(hoverEndpoint.point.x, hoverEndpoint.point.y, 25);
    }
    
    // Show instruction
    fill(0, 255, 100);
    noStroke();
    textSize(16);
    text("Release to connect", mouseX + 20, mouseY - 20);
  }
  
  // Draw width preview dot
  if (showWidthPreview && millis() < widthPreviewTimer) {
    // Draw semi-transparent background circle
    fill(255, 255, 255, 150);
    noStroke();
    ellipse(widthPreviewX, widthPreviewY, widthPreviewSize + 10);
    
    // Draw the actual width preview dot
    fill(100, 150, 255, 200);
    noStroke();
    ellipse(widthPreviewX, widthPreviewY, widthPreviewSize);
    
    // Draw width text
    fill(50);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(12);
    text(widthPreviewSize.toFixed(1) + "px", widthPreviewX, widthPreviewY + widthPreviewSize/2 + 15);
    textAlign(LEFT, BASELINE); // Reset text alignment
  } else if (millis() >= widthPreviewTimer) {
    showWidthPreview = false;
  }
  
  // Show subtle width preview on hover (desktop only, not during multi-touch)
  if (!isTouching && !isPinching && !isDraggingFromNode && touches.length === 0) {
    const hoveredLineIndex = getClickedLineIndex(mouseX, mouseY);
    if (hoveredLineIndex !== -1) {
      const hoveredWidth = lines[hoveredLineIndex].width || currentLineWidth;
      
      // Draw subtle hover preview
      fill(150, 200, 255, 100);
      noStroke();
      ellipse(mouseX, mouseY, hoveredWidth + 6);
      
      fill(150, 200, 255, 150);
      noStroke();
      ellipse(mouseX, mouseY, hoveredWidth);
      
      // Show scroll hint
      fill(100);
      noStroke();
      textAlign(CENTER, CENTER);
      textSize(10);
      text("scroll to adjust", mouseX, mouseY + hoveredWidth/2 + 12);
      textAlign(LEFT, BASELINE);
    }
  }
  
  // Check if we should promote current drawing to physics
  if (lines.length > 0 && millis() >= promotionScheduledAt && !isPinching && promotionScheduledAt > 0) {
    console.log(`Promoting letter to Planck physics body - drawingMode=${drawingMode}, scheduledAt=${promotionScheduledAt}, now=${millis()}`);
    promoteToPhysicsBody();
  }
  
  // Draw physics bodies (letters)
  stroke(20);
  noFill();
  
  for (const letter of letters) {
    if (!letter.body || !letter.body.isActive()) continue;
    
    const pos = letter.body.getPosition();
    const angle = letter.body.getAngle();
    
    push();
    translate(pos.x * SCALE, pos.y * SCALE);
    rotate(angle);
    
    // Highlight selected letter
    if (selectedLetter === letter) {
      // Draw selection outline
      stroke(0, 255, 0, 200);
      strokeWeight(3);
      noFill();
      
      // Get bounding box
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      
      for (const localLine of letter.localLines) {
        const startX = localLine.start.x * SCALE;
        const startY = localLine.start.y * SCALE;
        const endX = localLine.end.x * SCALE;
        const endY = localLine.end.y * SCALE;
        
        minX = Math.min(minX, startX, endX);
        maxX = Math.max(maxX, startX, endX);
        minY = Math.min(minY, startY, endY);
        maxY = Math.max(maxY, startY, endY);
      }
      
      const padding = 10;
      rect(minX - padding, minY - padding, 
           (maxX - minX) + 2 * padding, (maxY - minY) + 2 * padding);
    }
    
    // Draw letter lines with their original widths
    stroke(20);
    for (const localLine of letter.localLines) {
      strokeWeight(localLine.width || originalLineWidth);
      line(
        localLine.start.x * SCALE, 
        localLine.start.y * SCALE,
        localLine.end.x * SCALE, 
        localLine.end.y * SCALE
      );
    }
    
    // Show center of mass - HIDDEN
    // fill(100, 255, 100, 150);
    // noStroke();
    // ellipse(0, 0, 6);
    
    pop();
  }
  
  // Debug info
  fill(20);
  noStroke();
  textSize(16); // Increased from 14
  text("Lines: " + lines.length, 10, 30); // Adjusted spacing
  text("Letters: " + letters.length, 10, 55);
  text("Bodies in world: " + countBodies(), 10, 80);
  
  // Small button UI for shake controls - DISABLED (using HTML buttons instead)
  // drawShakeButtons();
  
  // Draw gravity direction indicator - DISABLED
  // drawGravityIndicator();
  
  if (promotionScheduledAt > 0 && lines.length > 0) {
    const timeLeft = Math.max(0, Math.ceil((promotionScheduledAt - millis()) / 1000));
    
    fill(255);
    textAlign(LEFT, BASELINE);
    textSize(16);
    if (isPinching) {
      text("Timer paused while pinching: " + timeLeft + "s", 10, height - 25);
    } else {
      text("Letters become physics objects in: " + timeLeft + "s", 10, height - 25);
    }
    
    // Visual countdown (only progress when not pinching)
    fill(255, 200, 0, 100);
    noStroke();
    if (!isPinching) {
      rect(0, height - 15, map(millis(), promotionScheduledAt - PROMOTION_DELAY, promotionScheduledAt, 0, width), 15);
    } else {
      // Show paused progress bar
      fill(255, 150, 0, 100);
      rect(0, height - 15, map(millis(), promotionScheduledAt - PROMOTION_DELAY, promotionScheduledAt, 0, width), 15);
    }
  }
  
  // Draw pose tracking visualization
  drawPoseTracking();
}

// Draw pose tracking skeleton and cursor
function drawPoseTracking() {
  // Always show current status at bottom of screen
  textAlign(LEFT, BASELINE);
  textSize(12);
  
  if (!poseTrackingEnabled) {
    fill(200, 200, 200);
    text("Pose tracking: OFF (click POSE OFF button to enable)", 20, height - 10);
    return;
  }
  
  fill(0, 255, 0);
  text(`Pose tracking: ON | Model ready: ${modelReady} | Video ready: ${videoReady} | Detection started: ${detectionStarted}`, 20, height - 10);
  
  if (!video) {
    fill(255, 255, 0);
    textSize(16);
    text("Status: No video feed - camera not initialized", 20, height - 50);
    return;
  }
  
  if (!modelReady) {
    fill(255, 255, 0);
    textSize(16);
    text("Status: Loading ML5.js body pose model...", 20, height - 50);
    return;
  }
  
  if (!detectionStarted) {
    fill(255, 255, 0);
    textSize(16);
    text("Status: Model loaded, starting detection...", 20, height - 50);
    return;
  }
  
  if (poses.length === 0) {
    fill(255, 150, 0);
    textSize(16);
    text("Status: Camera active - please stand in full view of camera", 20, height - 50);
    
    // Show a test cursor in center of screen to verify drawing works
    fill(255, 0, 255, 100);
    stroke(255, 255, 255);
    strokeWeight(2);
    ellipse(width/2, height/2, 40);
    text("TEST CURSOR", width/2 - 40, height/2 + 30);
    
    return;
  }
  
  // Show pose count for debugging
  fill(0, 255, 0);
  textSize(14);
  text(`✅ Poses detected: ${poses.length} | Keypoints: ${poses[0].keypoints.length}`, 20, height - 30);
  
  push();
  
  // Draw semi-transparent video background (optional)
  // tint(255, 100); // Make video transparent
  // image(video, 0, 0, width, height);
  // noTint();
  
  // Transform pose coordinates to canvas coordinates
  function transformKeypoint(pt) {
    // ml5.js gives pixel coordinates, we need to normalize them first
    const normalizedX = pt.x / video.width;
    const normalizedY = pt.y / video.height;
    
    return {
      x: (1 - normalizedX) * width,  // Flip X for mirror effect
      y: normalizedY * height,       // Direct Y mapping
      confidence: pt.confidence
    };
  }
  
  // Draw preview line from last point to cursor during drawing mode
  if (drawingMode && lastCreatedPoint && fingerTipPosition) {
    // Simple semi-transparent blue line with 20px stroke to match pose drawing
    stroke(0, 150, 255, 120);  // Semi-transparent blue
    strokeWeight(20);  // Match the pose drawing line width
    
    const startX = lastCreatedPoint.x;  // Already in screen coordinates
    const startY = lastCreatedPoint.y;  // Already in screen coordinates
    const endX = fingerTipPosition.x;
    const endY = fingerTipPosition.y;
    
    // Just draw a simple line - much faster
    line(startX, startY, endX, endY);
  }
  
  let pose = poses[0];
  
  // Draw the skeleton connections
  if (connections && connections.length > 0) {
    stroke(255, 0, 0, 200);  // Brighter red
    strokeWeight(3);         // Thicker lines
    
    for (let j = 0; j < connections.length; j++) {
      let pointAIndex = connections[j][0];
      let pointBIndex = connections[j][1];
      
      if (pointAIndex < pose.keypoints.length && pointBIndex < pose.keypoints.length) {
        let pointA = transformKeypoint(pose.keypoints[pointAIndex]);
        let pointB = transformKeypoint(pose.keypoints[pointBIndex]);
        
        if (pointA.confidence > 0.1 && pointB.confidence > 0.1) {
          line(pointA.x, pointA.y, pointB.x, pointB.y);
        }
      }
    }
  }
  
  // Draw keypoints with enhanced two-hand visualization (show all keypoints)
  for (let j = 0; j < pose.keypoints.length; j++) {
    let keypoint = transformKeypoint(pose.keypoints[j]);
    
    if (keypoint.confidence > 0.1) {
      // Left wrist (index 9) - CURSOR POSITION
      if (j === 9) {
        // Color changes based on current state
        if (isContinuousDrawing) {
          fill(0, 255, 0, 255);    // Green when actively drawing
          stroke(255, 255, 255, 255);
          strokeWeight(4);
          ellipse(keypoint.x, keypoint.y, 35);
        } else if (isDraggingLetter) {
          fill(255, 0, 255, 255);   // Magenta when grabbing
          stroke(255, 255, 255, 255);
          strokeWeight(4);
          ellipse(keypoint.x, keypoint.y, 35);
        } else if (isCreatingPointOrGrabbing) {
          fill(255, 100, 0, 200);   // Orange when cooling down after action
          stroke(255, 255, 255, 255);
          strokeWeight(3);
          ellipse(keypoint.x, keypoint.y, 25);
        } else {
          fill(0, 255, 255, 200);    // Cyan for normal cursor
          stroke(255, 255, 255, 255);
          strokeWeight(3);
          ellipse(keypoint.x, keypoint.y, 30);
        }
        
        // Draw crosshair for positioning
        stroke(255, 255, 255, 255);
        strokeWeight(2);
        line(keypoint.x - 15, keypoint.y, keypoint.x + 15, keypoint.y);
        line(keypoint.x, keypoint.y - 15, keypoint.x, keypoint.y + 15);
        
        // Show still-hand progress when hand is still
        if (stillHandTimer > 0 && !isContinuousDrawing && fingerTipPosition) {
          const stillDuration = millis() - stillHandTimer;
          const progress = Math.min(stillDuration / STILL_TIME_THRESHOLD, 1.0);
          
          // Choose color based on mode and object detection
          let progressColor = [255, 255, 0]; // Default yellow
          if (drawingMode) {
            progressColor = [0, 255, 100]; // Green for drawing mode
          } else {
            // In idle mode - check if hovering over object
            const letterAtPosition = getClickedLetter(fingerTipPosition.x, fingerTipPosition.y);
            if (letterAtPosition) {
              progressColor = [255, 100, 255]; // Magenta when hovering over grabbable object
            } else {
              // This shouldn't happen now since timer only starts when hovering
              progressColor = [100, 100, 100]; // Gray when no object (shouldn't show)
            }
          }
          
          // Draw progress circle
          stroke(progressColor[0], progressColor[1], progressColor[2], 200);
          strokeWeight(3);
          noFill();
          const progressAngle = progress * TWO_PI;
          arc(keypoint.x, keypoint.y, 50, 50, -HALF_PI, -HALF_PI + progressAngle);
          
          // Show countdown text
          if (progress < 1.0) {
            fill(progressColor[0], progressColor[1], progressColor[2], 255);
            noStroke();
            textAlign(CENTER, CENTER);
            textSize(12);
            const remainingMs = STILL_TIME_THRESHOLD - stillDuration;
            const remainingTime = Math.ceil(remainingMs / 100) / 10; // Show tenths of seconds
            text(remainingTime.toFixed(1) + "s", keypoint.x, keypoint.y - 40);
          }
        }
        
        // Label - show current state
        fill(255);
        noStroke();
        textAlign(CENTER, CENTER);
        textSize(10);
        if (isContinuousDrawing) {
          text("DRAWING", keypoint.x, keypoint.y + 25);
        } else if (isDraggingLetter) {
          text("GRABBING", keypoint.x, keypoint.y + 25);
        } else {
          text("CURSOR", keypoint.x, keypoint.y + 25);
        }
        
      // Right wrist (index 10) - DRAW CONTROL ONLY
      } else if (j === 10) {
        if (isFist) {
          // Right hand raised - DRAWING MODE
          fill(255, 0, 0, 255);    // Bright red for drawing
          stroke(255, 255, 255, 255);
          strokeWeight(4);
          ellipse(keypoint.x, keypoint.y, 35);
          
          fill(255);
          noStroke();
          textAlign(CENTER, CENTER);
          textSize(12);
          text("DRAW", keypoint.x, keypoint.y);
        } else {
          // Right hand lowered - IDLE MODE
          fill(255, 150, 0, 200);    // Orange for idle
          stroke(255, 255, 255, 255);
          strokeWeight(3);
          ellipse(keypoint.x, keypoint.y, 30);
          
          fill(255);
          noStroke();
          textAlign(CENTER, CENTER);
          textSize(10);
          text("IDLE", keypoint.x, keypoint.y);
        }
        
      } else {
        // Other keypoints - smaller and less prominent
        fill(0, 255, 0, 150);    // Green for other body parts
        stroke(255, 255, 255, 100);
        strokeWeight(1);
        ellipse(keypoint.x, keypoint.y, 8);
      }
    }
  }
  
  pop();
}

// Function to draw small shake control buttons
function drawShakeButtons() {
  const buttonWidth = 80;
  const buttonHeight = 30;
  const buttonY = 10; // Top of screen
  const spacing = 10;
  
  // Position buttons at top right
  const shakeDetectX = width - (buttonWidth * 2 + spacing + 10);
  const manualShakeX = width - (buttonWidth + 10);
  
  const shakeDetectButton = {
    x: shakeDetectX,
    y: buttonY,
    width: buttonWidth,
    height: buttonHeight
  };
  
  const manualShakeButton = {
    x: manualShakeX,
    y: buttonY,
    width: buttonWidth,
    height: buttonHeight
  };
  
  // Draw shake detection button
  if (deviceOrientationPermission) {
    fill(0, 200, 0, 150);
  } else {
    fill(200, 0, 0, 150);
  }
  
  // Highlight if hovering
  if (mouseX >= shakeDetectButton.x && mouseX <= shakeDetectButton.x + shakeDetectButton.width &&
      mouseY >= shakeDetectButton.y && mouseY <= shakeDetectButton.y + shakeDetectButton.height) {
    fill(255, 255, 0, 100);
  }
  
  noStroke();
  rect(shakeDetectButton.x, shakeDetectButton.y, shakeDetectButton.width, shakeDetectButton.height, 5);
  
  // Button text
  fill(0);
  textAlign(CENTER, CENTER);
  textSize(10);
  if (isRequestingPermission) {
    text("ASKING...", shakeDetectButton.x + shakeDetectButton.width/2, shakeDetectButton.y + shakeDetectButton.height/2);
  } else if (deviceOrientationPermission) {
    text("GYRO ON", shakeDetectButton.x + shakeDetectButton.width/2, shakeDetectButton.y + shakeDetectButton.height/2);
  } else {
    text("GYRO OFF", shakeDetectButton.x + shakeDetectButton.width/2, shakeDetectButton.y + shakeDetectButton.height/2);
  }
  
  // Draw manual shake button
  fill(100, 150, 255, 150);
  
  // Highlight if hovering
  if (mouseX >= manualShakeButton.x && mouseX <= manualShakeButton.x + manualShakeButton.width &&
      mouseY >= manualShakeButton.y && mouseY <= manualShakeButton.y + manualShakeButton.height) {
    fill(255, 255, 0, 100);
  }
  
  noStroke();
  rect(manualShakeButton.x, manualShakeButton.y, manualShakeButton.width, manualShakeButton.height, 5);
  
  // Button text
  fill(0);
  text("SHAKE", manualShakeButton.x + manualShakeButton.width/2, manualShakeButton.y + manualShakeButton.height/2);
  
  // Show shaking indicator
  if (millis() - shakeDebounce < 500) {
    fill(255, 0, 0);
    textAlign(RIGHT, BASELINE);
    textSize(12);
    text("SHAKING!", width - 10, buttonY + buttonHeight + 20);
  }
  
  // Reset text alignment
  textAlign(LEFT, BASELINE);
}

// Function to draw gravity direction indicator
function drawGravityIndicator() {
  if (!deviceOrientationPermission || !deviceOrientationEnabled) return;
  
  // Draw gravity indicator in top-left corner
  const indicatorSize = 60;
  const centerX = 40;
  const centerY = 40;
  
  // Background circle
  fill(0, 0, 0, 100);
  noStroke();
  ellipse(centerX, centerY, indicatorSize);
  
  // Get current gravity vector from world
  const gravity = world.getGravity();
  const gravityMag = Math.sqrt(gravity.x * gravity.x + gravity.y * gravity.y);
  
  if (gravityMag > 0) {
    // Normalize and scale for display
    const arrowLength = 20;
    const arrowX = (gravity.x / gravityMag) * arrowLength;
    const arrowY = (gravity.y / gravityMag) * arrowLength;
    
    // Draw gravity arrow
    stroke(255, 200, 0);
    strokeWeight(3);
    line(centerX, centerY, centerX + arrowX, centerY + arrowY);
    
    // Draw arrowhead
    const arrowHeadSize = 6;
    const angle = Math.atan2(arrowY, arrowX);
    
    line(
      centerX + arrowX, 
      centerY + arrowY,
      centerX + arrowX - arrowHeadSize * Math.cos(angle - Math.PI/6),
      centerY + arrowY - arrowHeadSize * Math.sin(angle - Math.PI/6)
    );
    
    line(
      centerX + arrowX, 
      centerY + arrowY,
      centerX + arrowX - arrowHeadSize * Math.cos(angle + Math.PI/6),
      centerY + arrowY - arrowHeadSize * Math.sin(angle + Math.PI/6)
    );
  }
  
  // Label
  fill(255);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(8);
  text("GRAVITY", centerX, centerY + indicatorSize/2 + 10);
  
  // Reset text alignment
  textAlign(LEFT, BASELINE);
}

function countBodies() {
  let count = 0;
  for (let body = world.getBodyList(); body; body = body.getNext()) {
    count++;
  }
  return count;
}

function promoteToPhysicsBody() {
  console.log("promoteToPhysicsBody called with", lines.length, "lines");
  if (lines.length === 0) {
    console.log("No lines to promote, returning");
    return;
  }
  
  console.log("Starting promotion to physics body...");
  
  // Calculate bounding box and center of mass
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let centerX = 0, centerY = 0;
  let totalMass = 0;
  let totalLineLength = 0;
  let totalLineWidth = 0;
  
  // First pass: find bounds and center of mass
  for (const line of lines) {
    const points = [line.a, line.b];
    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    
    // Add mass at line center
    const lineMass = line.length || dist(line.a.x, line.a.y, line.b.x, line.b.y);
    const lineCenterX = (line.a.x + line.b.x) / 2;
    const lineCenterY = (line.a.y + line.b.y) / 2;
    
    centerX += lineCenterX * lineMass;
    centerY += lineCenterY * lineMass;
    totalMass += lineMass;
    totalLineLength += lineMass;
    totalLineWidth += (line.width || originalLineWidth);
  }
  
  centerX /= totalMass;
  centerY /= totalMass;
  
  // Calculate letter size for density calculation
  const letterWidth = maxX - minX;
  const letterHeight = maxY - minY;
  const letterArea = letterWidth * letterHeight;
  const averageLineWidth = totalLineWidth / lines.length;
  
  // Calculate density based on letter size and thickness
  // Larger letters should be heavier, thicker lines should be denser
  const baseDensity = 0.1; // Much lighter base density for better shake response
  const sizeScale = Math.sqrt(letterArea) / 1000; // Scale based on area
  const thicknessScale = averageLineWidth / originalLineWidth; // Scale based on line thickness
  const calculatedDensity = baseDensity * (0.5 + sizeScale) * thicknessScale;
  
  console.log("Letter size:", letterWidth.toFixed(1), "x", letterHeight.toFixed(1), 
              "avg thickness:", averageLineWidth.toFixed(1), 
              "density:", calculatedDensity.toFixed(2));
  
  // Create dynamic body at center of mass
  const body = world.createBody({
    type: 'dynamic',
    position: { x: centerX / SCALE, y: centerY / SCALE },
    angle: 0,
    linearVelocity: { x: random(-2, 2), y: random(-1, 1) },
    angularVelocity: random(-2, 2),
    linearDamping: 0.1,
    angularDamping: 0.2
  });
  
  // Convert lines to local coordinates and create fixtures
  const localLines = [];
  
  for (const line of lines) {
    const localStart = {
      x: (line.a.x - centerX) / SCALE,
      y: (line.a.y - centerY) / SCALE
    };
    const localEnd = {
      x: (line.b.x - centerX) / SCALE, 
      y: (line.b.y - centerY) / SCALE
    };
    
    localLines.push({ start: localStart, end: localEnd, width: line.width });
    
    // Create a rectangle for each line segment using its width
    const lineVec = {
      x: localEnd.x - localStart.x,
      y: localEnd.y - localStart.y
    };
    const lineLength = Math.sqrt(lineVec.x * lineVec.x + lineVec.y * lineVec.y);
    const lineAngle = Math.atan2(lineVec.y, lineVec.x);
    
    if (lineLength > 0.01) { // Avoid tiny segments
      const lineCenterX = (localStart.x + localEnd.x) / 2;
      const lineCenterY = (localStart.y + localEnd.y) / 2;
      
      // Convert line width from pixels to physics units
      const physicsWidth = (line.width || originalLineWidth) / SCALE;
      
      // Use calculated density based on letter size and thickness
      body.createFixture({
        shape: planck.Box(lineLength / 2, physicsWidth / 2, { x: lineCenterX, y: lineCenterY }, lineAngle),
        density: calculatedDensity,
        friction: 0.6,
        restitution: 0.4
      });
    }
  }
  
  // Store letter data
  letters.push({
    body: body,
    localLines: localLines
  });
  
  console.log("Created Planck body with", localLines.length, "line fixtures");
  
  // Clear current drawing
  console.log("Clearing", lines.length, "lines from drawing buffer");
  lines = [];
  promotionScheduledAt = 0;
  timerPausedAt = 0;
  totalPausedTime = 0;
  console.log("Promotion complete, drawing cleared");
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  
  // Recreate floor and walls for new canvas size
  if (world) {
    // Remove old static bodies
    world.destroyBody(floorBody);
    
    // Remove walls (we'd need to track them to remove properly)
    // For simplicity, let's just recreate them
    createFloor();
    createWalls();
  }
}

// Clean up bodies that go out of bounds
function cleanupBodies() {
  for (let i = letters.length - 1; i >= 0; i--) {
    const letter = letters[i];
    if (!letter.body || !letter.body.isActive()) {
      letters.splice(i, 1);
      continue;
    }
    
    const pos = letter.body.getPosition();
    const x = pos.x * SCALE;
    const y = pos.y * SCALE;
    
    // Remove if way out of bounds
    if (x < -200 || x > width + 200 || y > height + 200) {
      world.destroyBody(letter.body);
      letters.splice(i, 1);
      console.log("Removed out-of-bounds letter");
    }
  }
}

// Call cleanup periodically
setInterval(cleanupBodies, 5000); // Every 5 seconds

// Function to find which endpoint/node is being clicked
function getClickedEndpoint(x, y, threshold = 15) {
  // Check all line endpoints
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Check point A
    if (dist(x, y, line.a.x, line.a.y) <= threshold) {
      return { type: 'endpoint', lineIndex: i, point: line.a, pointType: 'a' };
    }
    
    // Check point B  
    if (dist(x, y, line.b.x, line.b.y) <= threshold) {
      return { type: 'endpoint', lineIndex: i, point: line.b, pointType: 'b' };
    }
  }
  
  return null;
}

// Function to check if a point is near a line
function isPointNearLine(px, py, lineObj, threshold = 15) { // Increased threshold for mobile
  const { a, b } = lineObj;
  
  // Calculate distance from point to line segment
  const A = px - a.x;
  const B = py - a.y;
  const C = b.x - a.x;
  const D = b.y - a.y;
  
  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  
  if (lenSq === 0) return dist(px, py, a.x, a.y) <= threshold;
  
  let t = Math.max(0, Math.min(1, dot / lenSq));
  const projection = { x: a.x + t * C, y: a.y + t * D };
  
  return dist(px, py, projection.x, projection.y) <= threshold;
}

// Function to find which line is being clicked
function getClickedLineIndex(x, y) {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (isPointNearLine(x, y, lines[i])) {
      return i;
    }
  }
  return -1;
}

// Mouse event handlers for node-based line connection
function mousePressed() {
  // Block mouse events during multi-touch
  if (touches.length >= 2 || isPinching) {
    console.log("Mouse blocked: Multi-touch detected");
    return;
  }

  // Buttons are now handled by HTML elements, skip p5.js button detection
  // Check compact buttons (matching drawShakeButtons layout - top right)
  // const buttonWidth = 80;
  // const buttonHeight = 30;
  // const buttonY = 10; // Top of screen
  // const spacing = 10;
  
  // Position buttons at top right
  // const shakeDetectX = width - (buttonWidth * 2 + spacing + 10);
  // const manualShakeX = width - (buttonWidth + 10);
  
  // Check if clicking on shake detection button
  // if (mouseX >= shakeDetectX && mouseX <= shakeDetectX + buttonWidth && 
  //     mouseY >= buttonY && mouseY <= buttonY + buttonHeight) {
  //   if (!deviceOrientationPermission) {
  //     console.log("Manual request for device motion permission");
  //     requestDeviceMotionPermission();
  //   }
  //   return;
  // }
  
  // Check if clicking on manual shake button
  // if (mouseX >= manualShakeX && mouseX <= manualShakeX + buttonWidth && 
  //     mouseY >= buttonY && mouseY <= buttonY + buttonHeight) {
  //   console.log("Manual shake triggered");
  //   applyShakeForces(MANUAL_SHAKE_INTENSITY);
  //   shakeDebounce = millis();
  //   return;
  // }

  // First check if clicking on a letter for selection/dragging
  const clickedLetter = getClickedLetter(mouseX, mouseY);
  if (clickedLetter) {
    selectedLetter = clickedLetter;
    isDraggingLetter = true;
    
    // Calculate offset from letter center for smooth dragging
    const pos = clickedLetter.body.getPosition();
    letterDragOffset.x = mouseX - (pos.x * SCALE);
    letterDragOffset.y = mouseY - (pos.y * SCALE);
    
    // Initialize drag history for velocity tracking
    letterDragHistory = [{ x: mouseX, y: mouseY, time: millis() }];
    
    // Make the body kinematic (moveable but not affected by physics)
    clickedLetter.body.setType('kinematic');
    
    console.log("Selected and started dragging letter");
    return;
  }
  
  // If not clicking on a letter, deselect any selected letter
  if (selectedLetter && !isDraggingLetter) {
    selectedLetter.body.setType('dynamic'); // Return to physics
    selectedLetter = null;
  }

  // Check for double click for new disconnected line
  if (millis() - doubleTapTimer < doubleTapDelay) {
    // Double click: start new disconnected line using drag mode
    isDraggingFromNode = true;
    dragSourcePoint = getOrCreatePoint(mouseX, mouseY);
    doubleTapTimer = 0;
    console.log("Double click: New disconnected line started");
    return;
  }

  doubleTapTimer = millis();

  // Check if clicking on an endpoint to start dragging
  const clickedEndpoint = getClickedEndpoint(mouseX, mouseY);
  if (clickedEndpoint) {
    isDraggingFromNode = true;
    dragSourcePoint = clickedEndpoint.point;
    console.log("Started dragging from endpoint");
    return;
  }

  // Always start drag-to-create mode for new lines (whether first line or disconnected line)
  isDraggingFromNode = true;
  dragSourcePoint = getOrCreatePoint(mouseX, mouseY);
  console.log("Started drag-to-create line");
  return;
}function mouseDragged() {
  // Block mouse dragging during multi-touch
  if (touches.length >= 2 || isPinching) {
    console.log("Mouse drag blocked: Multi-touch detected");
    return;
  }

  // Handle letter dragging
  if (isDraggingLetter && selectedLetter) {
    const newX = (mouseX - letterDragOffset.x) / SCALE;
    const newY = (mouseY - letterDragOffset.y) / SCALE;
    
    // Move the letter's physics body
    selectedLetter.body.setPosition({ x: newX, y: newY });
    
    // Track drag history for velocity calculation
    letterDragHistory.push({ x: mouseX, y: mouseY, time: millis() });
    
    // Keep only recent history
    if (letterDragHistory.length > maxDragHistorySize) {
      letterDragHistory.shift();
    }
    
    return;
  }

  // Visual feedback for node dragging is handled in draw()
  // No other action needed during drag
}

function mouseReleased() {
  // Block mouse release during multi-touch
  if (touches.length >= 2 || isPinching) {
    console.log("Mouse release blocked: Multi-touch detected");
    return;
  }
  
  // Handle letter dropping
  if (isDraggingLetter && selectedLetter) {
    // Calculate throw velocity from drag history
    const throwVelocity = calculateThrowVelocity();
    
    // Return letter to dynamic physics
    selectedLetter.body.setType('dynamic');
    
    // Apply the throw velocity
    selectedLetter.body.setLinearVelocity(throwVelocity);
    
    // Clear drag state and selection
    isDraggingLetter = false;
    selectedLetter = null; // Remove green border
    letterDragHistory = [];
    
    console.log("Dropped letter with velocity:", throwVelocity.x.toFixed(2), throwVelocity.y.toFixed(2));
    return;
  }
  
  // Complete connection when releasing drag from node
  if (isDraggingFromNode && dragSourcePoint) {
    // Check if releasing over another endpoint
    const targetEndpoint = getClickedEndpoint(mouseX, mouseY);
    if (targetEndpoint && targetEndpoint.point !== dragSourcePoint) {
      // Connect to existing endpoint
      const len = dist(dragSourcePoint.x, dragSourcePoint.y, targetEndpoint.point.x, targetEndpoint.point.y);
      if (len >= 2.0) {
        lines.push({ 
          a: dragSourcePoint, 
          b: targetEndpoint.point, 
          length: len, 
          width: currentLineWidth 
        });
        console.log("✓ Connected line to existing endpoint! Length:", len.toFixed(2));
        setPromotionTimer();
      }
    } else {
      // Create new endpoint at mouse position
      const newPoint = getOrCreatePoint(mouseX, mouseY);
      const len = dist(dragSourcePoint.x, dragSourcePoint.y, newPoint.x, newPoint.y);
      if (len >= 2.0) {
        lines.push({ 
          a: dragSourcePoint, 
          b: newPoint, 
          length: len, 
          width: currentLineWidth 
        });
        console.log("✓ Connected line to new point! Length:", len.toFixed(2));
        setPromotionTimer();
      }
    }
    
    isDraggingFromNode = false;
    dragSourcePoint = null;
  }
}

// Mouse wheel for line width adjustment (desktop)
function mouseWheel(event) {
  // Block mouse wheel during multi-touch
  if (touches.length >= 2 || isPinching) {
    console.log("Mouse wheel blocked: Multi-touch detected");
    return false;
  }
  
  // Find if mouse is over a line
  const hoveredLineIndex = getClickedLineIndex(mouseX, mouseY);
  
  if (hoveredLineIndex !== -1) {
    // Adjust specific line width
    const currentWidth = lines[hoveredLineIndex].width || currentLineWidth;
    const newWidth = Math.max(1, Math.min(20, currentWidth - event.delta * 0.5));
    lines[hoveredLineIndex].width = newWidth;
    widthPreviewSize = newWidth;
    console.log("Scroll: Adjusted line width to", newWidth.toFixed(1));
    
    // Reset promotion timer when modifying existing lines
    if (lines.length > 0) {
      setPromotionTimer();
    }
  } else {
    // Adjust global line width for new lines
    currentLineWidth = Math.max(1, Math.min(20, currentLineWidth - event.delta * 0.5));
    widthPreviewSize = currentLineWidth;
    console.log("Scroll: Global line width set to", currentLineWidth.toFixed(1));
  }
  
  // Show width preview at cursor
  showWidthPreview = true;
  widthPreviewX = mouseX;
  widthPreviewY = mouseY;
  widthPreviewTimer = millis() + 1500; // Show for 1.5 seconds
  
  // Prevent page scrolling
  return false;
}

// Touch event handlers for mobile support
function touchStarted() {
  // Handle multi-touch for pinch gestures - this takes priority
  if (touches.length === 2) {
    isPinching = true;
    initialPinchDistance = dist(touches[0].x, touches[0].y, touches[1].x, touches[1].y);
    pinchCenterX = (touches[0].x + touches[1].x) / 2;
    pinchCenterY = (touches[0].y + touches[1].y) / 2;
    
    // Pause the promotion timer
    if (promotionScheduledAt > 0 && timerPausedAt === 0) {
      timerPausedAt = millis();
      console.log("Timer paused at", timerPausedAt);
    }
    
    console.log("Started pinch gesture");
    
    // Cancel any other touch interactions completely
    isTouching = false;
    isDraggingFromNode = false;
    dragSourcePoint = null;
    return false;
  }
  
  // Only proceed with single touch if not pinching
  if (isPinching) return false;

  // Buttons are now handled by HTML elements, skip p5.js button detection
  // Check compact buttons (matching drawShakeButtons layout - top right)
  // const buttonWidth = 80;
  // const buttonHeight = 30;
  // const buttonY = 10; // Top of screen
  // const spacing = 10;
  
  // Position buttons at top right
  // const shakeDetectX = width - (buttonWidth * 2 + spacing + 10);
  // const manualShakeX = width - (buttonWidth + 10);

  // Check if touching shake detection button
  // if (mouseX >= shakeDetectX && mouseX <= shakeDetectX + buttonWidth && 
  //     mouseY >= buttonY && mouseY <= buttonY + buttonHeight) {
  //   if (!deviceOrientationPermission) {
  //     console.log("Touch: Manual request for device motion permission");
  //     requestDeviceMotionPermission();
  //   }
  //   return false;
  // }
  
  // Check if touching manual shake button
  // if (mouseX >= manualShakeX && mouseX <= manualShakeX + buttonWidth && 
  //     mouseY >= buttonY && mouseY <= buttonY + buttonHeight) {
  //   console.log("Touch: Manual shake triggered");
  //   applyShakeForces(MANUAL_SHAKE_INTENSITY);
  //   shakeDebounce = millis();
  //   return false;
  // }

  // Touch-based drawing and interaction
  isTouching = true;
  touchStartTime = millis();
  lastTouchPos = { x: mouseX, y: mouseY };
  
  // Check for double tap
  if (millis() - doubleTapTimer < doubleTapDelay) {
    // Double tap: start new disconnected line using drag mode
    isDraggingFromNode = true;
    dragSourcePoint = getOrCreatePoint(mouseX, mouseY);
    doubleTapTimer = 0;
    console.log("Touch: Double tap - New disconnected line started");
    return false;
  }
  
  doubleTapTimer = millis();
  
  // First check if touching a letter for selection/dragging
  const clickedLetter = getClickedLetter(mouseX, mouseY);
  if (clickedLetter) {
    selectedLetter = clickedLetter;
    isDraggingLetter = true;
    
    // Calculate offset from letter center for smooth dragging
    const pos = clickedLetter.body.getPosition();
    letterDragOffset.x = mouseX - (pos.x * SCALE);
    letterDragOffset.y = mouseY - (pos.y * SCALE);
    
    // Initialize drag history for velocity tracking
    letterDragHistory = [{ x: mouseX, y: mouseY, time: millis() }];
    
    // Make the body kinematic (moveable but not affected by physics)
    clickedLetter.body.setType('kinematic');
    
    console.log("Touch: Selected and started dragging letter");
    return false;
  }
  
  // If not touching a letter, deselect any selected letter
  if (selectedLetter && !isDraggingLetter) {
    selectedLetter.body.setType('dynamic'); // Return to physics
    selectedLetter = null;
  }
  
  // Check if touching an endpoint to start dragging
  const clickedEndpoint = getClickedEndpoint(mouseX, mouseY);
  if (clickedEndpoint) {
    isDraggingFromNode = true;
    dragSourcePoint = clickedEndpoint.point;
    console.log("Touch: Started dragging from endpoint");
    return false;
  }
  
  // Always start drag-to-create mode for new lines (whether first line or disconnected line)
  isDraggingFromNode = true;
  dragSourcePoint = getOrCreatePoint(mouseX, mouseY);
  console.log("Touch: Started drag-to-create line");
  return false;
  
  return false;
}

function touchMoved() {
  // Handle pinch gesture for line width - this takes absolute priority
  if (isPinching && touches.length === 2) {
    const currentPinchDistance = dist(touches[0].x, touches[0].y, touches[1].x, touches[1].y);
    const pinchChange = (currentPinchDistance - initialPinchDistance) * 0.02;
    
    // Update pinch center
    pinchCenterX = (touches[0].x + touches[1].x) / 2;
    pinchCenterY = (touches[0].y + touches[1].y) / 2;
    
    // Find if pinching over a specific line
    const hoveredLineIndex = getClickedLineIndex(pinchCenterX, pinchCenterY);
    
    if (hoveredLineIndex !== -1) {
      // Adjust specific line width
      const currentWidth = lines[hoveredLineIndex].width || currentLineWidth;
      const newWidth = Math.max(1, Math.min(20, currentWidth + pinchChange));
      lines[hoveredLineIndex].width = newWidth;
      widthPreviewSize = newWidth;
      console.log("Pinch: Adjusted line width to", newWidth.toFixed(1));
      
      // Reset promotion timer when modifying existing lines
      if (lines.length > 0) {
        setPromotionTimer();
      }
    } else {
      // Adjust global line width
      currentLineWidth = Math.max(1, Math.min(20, currentLineWidth + pinchChange));
      widthPreviewSize = currentLineWidth;
    }
    
    // Show width preview at pinch center
    showWidthPreview = true;
    widthPreviewX = pinchCenterX;
    widthPreviewY = pinchCenterY;
    widthPreviewTimer = millis() + 2000; // Show for 2 seconds
    
    return false;
  }
  
  // If we're pinching, ignore all other touch movement
  if (isPinching) return false;
  
  // Handle letter dragging
  if (isDraggingLetter && selectedLetter) {
    const newX = (mouseX - letterDragOffset.x) / SCALE;
    const newY = (mouseY - letterDragOffset.y) / SCALE;
    
    // Move the letter's physics body
    selectedLetter.body.setPosition({ x: newX, y: newY });
    
    // Track drag history for velocity calculation
    letterDragHistory.push({ x: mouseX, y: mouseY, time: millis() });
    
    // Keep only recent history
    if (letterDragHistory.length > maxDragHistorySize) {
      letterDragHistory.shift();
    }
    
    return false;
  }
  
  if (!isTouching) return false;
  
  // Visual feedback for node dragging is handled in draw()
  return false;
}

function touchEnded() {
  // Handle end of pinch gesture - this takes priority
  if (isPinching) {
    isPinching = false;
    initialPinchDistance = 0;
    
    // Resume the promotion timer
    if (timerPausedAt > 0 && promotionScheduledAt > 0) {
      const pausedDuration = millis() - timerPausedAt;
      totalPausedTime += pausedDuration;
      promotionScheduledAt += pausedDuration;
      console.log("Timer resumed, added", pausedDuration, "ms pause time");
      timerPausedAt = 0;
    }
    
    // Keep width preview visible a bit longer after pinch ends
    widthPreviewTimer = millis() + 1000;
    console.log("Touch: Pinch gesture ended");
    
    // Reset other touch states when pinch ends
    isTouching = false;
    touchStartTime = 0;
    lastTouchPos = null;
    return false;
  }
  
  // Only handle single touch endings if we weren't pinching
  if (touches.length === 0) {
    // Handle letter dropping
    if (isDraggingLetter && selectedLetter) {
      // Calculate throw velocity from drag history
      const throwVelocity = calculateThrowVelocity();
      
      // Return letter to dynamic physics
      selectedLetter.body.setType('dynamic');
      
      // Apply the throw velocity
      selectedLetter.body.setLinearVelocity(throwVelocity);
      
      // Clear drag state and selection
      isDraggingLetter = false;
      selectedLetter = null; // Remove green border
      letterDragHistory = [];
      
      console.log("Touch: Dropped letter with velocity:", throwVelocity.x.toFixed(2), throwVelocity.y.toFixed(2));
    }
    
    // Complete connection when ending drag from node
    if (isDraggingFromNode && dragSourcePoint) {
      // Check if ending over another endpoint
      const targetEndpoint = getClickedEndpoint(mouseX, mouseY);
      if (targetEndpoint && targetEndpoint.point !== dragSourcePoint) {
        // Connect to existing endpoint
        const len = dist(dragSourcePoint.x, dragSourcePoint.y, targetEndpoint.point.x, targetEndpoint.point.y);
        if (len >= 2.0) {
          lines.push({ 
            a: dragSourcePoint, 
            b: targetEndpoint.point, 
            length: len, 
            width: currentLineWidth 
          });
          console.log("Touch: ✓ Connected to existing endpoint!");
          setPromotionTimer();
        }
      } else {
        // Create new endpoint
        const newPoint = getOrCreatePoint(mouseX, mouseY);
        const len = dist(dragSourcePoint.x, dragSourcePoint.y, newPoint.x, newPoint.y);
        if (len >= 2.0) {
          lines.push({ 
            a: dragSourcePoint, 
            b: newPoint, 
            length: len, 
            width: currentLineWidth 
          });
          console.log("Touch: ✓ Connected to new point!");
          setPromotionTimer();
        }
      }
      
      isDraggingFromNode = false;
      dragSourcePoint = null;
    }
    
  isTouching = false;
  touchStartTime = 0;
  lastTouchPos = null;
}

return false;
}

// Helper function to set promotion timer and reset pause tracking
function setPromotionTimer() {
  // Don't set promotion timer during pose drawing mode - let pose system handle it
  if (drawingMode) {
    console.log("⚠️ Skipping promotion timer during pose drawing mode");
    return;
  }
  
  promotionScheduledAt = millis() + PROMOTION_DELAY;
  timerPausedAt = 0;
  totalPausedTime = 0;
}

// Helper function to create a single straight line between two points
function createStraightLine(startPoint, endPoint) {
  console.log(`🔗 Creating line from (${startPoint.x.toFixed(1)}, ${startPoint.y.toFixed(1)}) to (${endPoint.x.toFixed(1)}, ${endPoint.y.toFixed(1)})`);
  
  // Create physics body for the line
  const body = world.createBody({
    type: 'dynamic',
    position: { 
      x: (startPoint.x + endPoint.x) / 2, 
      y: (startPoint.y + endPoint.y) / 2 
    },
    angularDamping: 0.5,
    linearDamping: 0.1
  });
  
  // Calculate line dimensions
  const dx = endPoint.x - startPoint.x;
  const dy = endPoint.y - startPoint.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx);
  
  if (length > 0.1) { // Only create if line has meaningful length
    // Create rectangular fixture for the line
    const box = planck.Box(length / 2, 0.1); // Half-width, thin height
    body.createFixture({
      shape: box,
      density: 0.1,
      friction: 0.6,
      restitution: 0.4
    });
    
    // Set rotation
    body.setAngle(angle);
    
    // Store as a line-like object
    const lineObject = {
      body: body,
      localLines: [{ 
        start: { x: -length/2, y: 0 }, 
        end: { x: length/2, y: 0 } 
      }],
      name: "─",
      isLine: true
    };
    
    letters.push(lineObject);
    console.log(`✨ Created physics line with length ${length.toFixed(1)}`);
    return lineObject;
  }
  
  return null;
}

// Helper function to create straight line segments between points (like drag drawing)
function createStraightLinesFromPoints(points) {
  if (points && points.length >= 2) {
    // Create direct line segments between consecutive points (straighter lines)
    for (let i = 0; i < points.length - 1; i++) {
      const start = points[i];
      const end = points[i + 1];
      
      // Create a single straight line between these two points
      const lineObj = {
        a: { x: start.x, y: start.y },
        b: { x: end.x, y: end.y },
        width: currentLineWidth
      };
      
      lines.push(lineObj);
      console.log(`Created straight line from (${start.x.toFixed(1)}, ${start.y.toFixed(1)}) to (${end.x.toFixed(1)}, ${end.y.toFixed(1)})`);
    }
    
    console.log(`✨ Created ${points.length - 1} straight line segments from ${points.length} points`);
  }
}

// Helper function to create physics bodies from a series of points
function createLineFromPoints(points) {
  if (points && points.length > 1) {
    // Convert screen coordinates to physics world coordinates and create line segments
    for (let i = 0; i < points.length - 1; i++) {
      const start = points[i];
      const end = points[i + 1];
      
      const lineObj = {
        a: { x: start.x, y: start.y },
        b: { x: end.x, y: end.y },
        width: currentLineWidth
      };
      
      lines.push(lineObj);
    }
    
    console.log(`✋ Created physics line with ${points.length} points`);
  }
}

// Helper function to add point to current line (for hand tracking)
function addLinePoint(x, y) {
  if (!isDrawing) {
    // Start new line
    currentLine = [];
    isDrawing = true;
  }
  
  currentLine.push({ x: x, y: y });
}

// Helper function to finish current line (for hand tracking)
function finishLine() {
  if (isDrawing && currentLine.length > 1) {
    // Convert screen coordinates to physics world coordinates and create line segments
    for (let i = 0; i < currentLine.length - 1; i++) {
      const start = currentLine[i];
      const end = currentLine[i + 1];
      
      const lineObj = {
        a: { x: start.x, y: start.y },
        b: { x: end.x, y: end.y },
        width: currentLineWidth
      };
      
      lines.push(lineObj);
    }
    
    console.log(`✋ Hand drew line with ${currentLine.length} points`);
  }
  
  // Reset drawing state
  isDrawing = false;
  currentLine = [];
}