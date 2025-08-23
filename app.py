import os
from datetime import datetime
from flask import Flask, jsonify, render_template
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_cors import CORS

# --- 1. APPLICATION SETUP & CONFIGURATION ---

# Get the absolute path of the directory where this file is located
basedir = os.path.abspath(os.path.dirname(__file__))

# Create the Flask application instance
app = Flask(__name__)
application=app
# Configure the database
# Suppress a warning from SQLAlchemy
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
# Define the path for the SQLite database file
app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get('DATABASE_URL') or \
    'sqlite:///' + os.path.join(basedir, 'fire_log.db')

# --- 2. INITIALIZE EXTENSIONS ---

# Initialize the SQLAlchemy database object
db = SQLAlchemy(app)
# Initialize the Migrate object for handling database migrations
migrate = Migrate(app, db)
# Initialize CORS for cross-origin requests
CORS(app)


# --- 3. DATABASE MODEL DEFINITION ---

class Event(db.Model):
    """Represents a single fire event in the database."""
    id = db.Column(db.Integer, primary_key=True)
    fire_alert_time = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    extinguish_time = db.Column(db.DateTime, nullable=True)
    status = db.Column(db.String(20), nullable=False, default='active')

    def __repr__(self):
        return f'<Event {self.id} - Status: {self.status}>'

    def to_dict(self):
        """Serializes the model object to a dictionary for JSON responses."""
        return {
            'id': self.id,
            'fire_alert_time': self.fire_alert_time.isoformat() if self.fire_alert_time else None,
            'extinguish_time': self.extinguish_time.isoformat() if self.extinguish_time else None,
            'status': self.status
        }


# --- 4. API ENDPOINTS (ROUTES) ---
@app.route('/')
def index():
    """Dashboard home page"""
    return render_template('index.html')

@app.route('/api')
def api_info():
    """API information endpoint"""
    return "Fire Alert System Backend API is running."

@app.route('/fire_alert', methods=['GET'])
def fire_alert():
    """
    API endpoint to log a new fire alert.
    Creates a new Event record with the current time and 'active' status.
    """
    try:
        # Create a new Event object. Defaults handle the time and status.
        new_event = Event()
        db.session.add(new_event)
        db.session.commit()
        
        print(f"SUCCESS: New fire alert logged with ID: {new_event.id} at {new_event.fire_alert_time}")
        
        return jsonify({
            'status': 'success',
            'message': 'New fire alert logged.',
            'event': new_event.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        print(f"ERROR: Could not log fire alert. {e}")
        return jsonify({'status': 'error', 'message': 'Could not log fire alert.'}), 500


@app.route('/fire_extinguished', methods=['GET'])
def fire_extinguished():
    """
    API endpoint to mark the current fire as extinguished.
    Finds the most recent 'active' event and updates its status and time.
    """
    try:
        # Find the most recent 'active' event using a query
        active_event = Event.query.filter_by(status='active').order_by(Event.fire_alert_time.desc()).first()

        if not active_event:
            print("ERROR: 'Extinguished' signal received, but no active fire found.")
            return jsonify({
                'status': 'error',
                'message': 'No active fire event found to extinguish.'
            }), 404
        
        # Update the event's status and extinguish time
        active_event.status = 'extinguished'
        active_event.extinguish_time = datetime.utcnow()
        db.session.commit()
        
        print(f"SUCCESS: Fire event ID {active_event.id} marked as extinguished.")
        
        return jsonify({
            'status': 'success',
            'message': f'Fire event {active_event.id} marked as extinguished.',
            'event': active_event.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        print(f"ERROR: Could not update event. {e}")
        return jsonify({'status': 'error', 'message': 'Could not update event.'}), 500


@app.route('/events', methods=['GET'])
def get_events():
    """
    Endpoint to retrieve all fire events.
    """
    events = Event.query.order_by(Event.id.desc()).all()
    events_list = [event.to_dict() for event in events]
    return jsonify(events_list), 200


@app.route('/status', methods=['GET'])
def get_status():
    """
    Bonus endpoint to check the status of the most recent event.
    """
    latest_event = Event.query.order_by(Event.id.desc()).first()

    if not latest_event:
        return jsonify({'status': 'no_events', 'message': 'No events logged yet.'}), 404

    return jsonify(latest_event.to_dict()), 200


# --- 5. SCRIPT EXECUTION ---

# This block allows running the app directly using `python single_file_app.py`
# However, using `flask run` is recommended for development.
if __name__ == '__main__':
    # Makes the server accessible on your local network so the ESP32 can reach it
    app.run(host='0.0.0.0', port=5000, debug=True)