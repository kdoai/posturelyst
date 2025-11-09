
import type { Settings, Stretch } from './types';

export const INITIAL_SETTINGS: Settings = {
    showSkeleton: true,
    alertThreshold: {
        score: 65, // Alert if score drops below this
        sittingTime: 60, // Alert after sitting for this long (minutes)
    },
    weights: {
        neckAngle: 2.5,
        shoulderTilt: 2.0,
    },
    degradationConfig: {
        level: 'MIDDLE',
        threshold: 85,
        durationMinutes: 3,
    }
};

export const STRETCHES: { [key: string]: Stretch } = {
    CHIN_TUCKS: {
        name: "Chin Tucks",
        description: "Sit or stand tall. Gently draw your chin back as if making a double chin, holding for 5 seconds. Helps reset forward head posture."
    },
    SHOULDER_ROLLS: {
        name: "Shoulder Rolls",
        description: "Slowly roll your shoulders up towards your ears, then back and down. Repeat 5 times to release tension in the neck and shoulders."
    },
    CHEST_STRETCH: {
        name: "Doorway Chest Stretch",
        description: "Stand in a doorway and place your forearms on the frame. Gently step forward until you feel a stretch in your chest. Hold for 30 seconds."
    },
    UPPER_BACK_STRETCH: {
        name: "Upper Back Stretch",
        description: "Extend your arms forward, interlace your fingers, and round your upper back. Feel the stretch between your shoulder blades. Hold for 20-30 seconds."
    }
};