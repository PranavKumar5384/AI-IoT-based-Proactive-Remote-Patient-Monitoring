import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Bell, Clock, User, Heart, Thermometer, Droplets } from "lucide-react";

interface Alert {
  id: string;
  patientId: string;
  patientName: string;
  type: string;
  
  message: string;
  severity: "low" | "medium" | "high" | "critical";
  timestamp: string;
  status: "active" | "acknowledged" | "resolved";
}

// Function to fetch alerts from the backend (no mock data)
const fetchAlerts = async (): Promise<Alert[]> => {
  const BACKEND_URL = "/api/alerts"; 

  try {
    const response = await fetch(BACKEND_URL);
    if (!response.ok) {
      console.error(`HTTP error! status: ${response.status}`);
      return []; // Return empty array on failure
    }
    const data: Alert[] = await response.json();
    // Sort by timestamp descending (most recent first)
    return data.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  } catch (error) {
    console.error("Failed to fetch alerts:", error);
    return []; // Return empty array on network/other error
  }
};


export function AlertManagement() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [filter, setFilter] = useState<"all" | "active" | "acknowledged" | "resolved">("all");
  const [isLoading, setIsLoading] = useState(true);

  // Function to handle status update on the backend
  const updateAlertStatus = async (alertId: string, newStatus: "acknowledged" | "resolved") => {
    const UPDATE_URL = `/api/alerts/${alertId}/status`; 
    
    // Optimistic update for immediate UI feedback
    setAlerts(alerts.map(alert => 
      alert.id === alertId 
        ? { ...alert, status: newStatus }
        : alert
    ));
    
    try {
        const response = await fetch(UPDATE_URL, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus }) 
        });

        if (!response.ok) {
            // If the backend fails, revert the optimistic update
            console.error(`Failed to update alert status ${alertId} on backend. HTTP status: ${response.status}`);
            const originalStatus = alerts.find(a => a.id === alertId)?.status || "active";
            setAlerts(alerts.map(alert => 
                alert.id === alertId 
                    ? { ...alert, status: originalStatus as "active" | "acknowledged" | "resolved" }
                    : alert
            ));
        }

    } catch (error) {
        console.error("Network error during alert status update:", error);
    }
  }


  // Fetch alerts on component mount and set up polling
  useEffect(() => {
    const loadAlerts = async () => {
      setIsLoading(true);
      const data = await fetchAlerts();
      setAlerts(data);
      setIsLoading(false);
    };

    loadAlerts();
    // Set up polling for real-time updates (poll every 15 seconds)
    const intervalId = setInterval(loadAlerts, 15000); 

    return () => clearInterval(intervalId); // Cleanup interval on unmount
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "critical":
        return "bg-red-100 text-red-700";
      case "high":
        return "bg-orange-100 text-orange-700";
      case "medium":
        return "bg-yellow-100 text-yellow-700";
      case "low":
        return "bg-blue-100 text-blue-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-red-100 text-red-700";
      case "acknowledged":
        return "bg-yellow-100 text-yellow-700";
      case "resolved":
        return "bg-green-100 text-green-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const getAlertIcon = (type: string) => {
    switch (type) {
      case "high_heart_rate":
        return <Heart className="h-4 w-4 text-red-600" />;
      case "high_temperature":
        return <Thermometer className="h-4 w-4 text-orange-600" />;
      case "low_spo2":
        return <Droplets className="h-4 w-4 text-blue-600" />;
      case "ml_anomaly":
        return <AlertTriangle className="h-4 w-4 text-purple-600" />;
      case "fall_detected":
        return <AlertTriangle className="h-4 w-4 text-red-600" />;
      default:
        return <Bell className="h-4 w-4 text-gray-600" />;
    }
  };

  const handleAcknowledge = (alertId: string) => {
    updateAlertStatus(alertId, "acknowledged");
  };

  const handleResolve = (alertId: string) => {
    updateAlertStatus(alertId, "resolved");
  };

  const filteredAlerts = alerts.filter(alert => 
    filter === "all" || alert.status === filter
  );

  const activeAlerts = alerts.filter(alert => alert.status === "active");
  const criticalAlerts = alerts.filter(alert => alert.severity === "critical" && alert.status === "active");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Alert Management</h2>
        <p className="text-muted-foreground">Monitor and manage patient health alerts</p>
      </div>

      {/* Alert Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Bell className="h-4 w-4 text-blue-600" />
              <div>
                <p className="text-sm text-muted-foreground">Total Alerts</p>
                <p className="text-2xl font-bold">{alerts.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <div>
                <p className="text-sm text-muted-foreground">Active Alerts</p>
                <p className="text-2xl font-bold text-red-600">{activeAlerts.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <div>
                <p className="text-sm text-muted-foreground">Critical Alerts</p>
                <p className="text-2xl font-bold text-red-600">{criticalAlerts.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Clock className="h-4 w-4 text-green-600" />
              <div>
                <p className="text-sm text-muted-foreground">Resolved</p>
                <p className="text-2xl font-bold text-green-600">
                  {alerts.filter(alert => alert.status === "resolved").length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Buttons */}
      <div className="flex space-x-2">
        <Button
          variant={filter === "all" ? "default" : "outline"}
          onClick={() => setFilter("all")}
        >
          All ({alerts.length})
        </Button>
        <Button
          variant={filter === "active" ? "default" : "outline"}
          onClick={() => setFilter("active")}
        >
          Active ({activeAlerts.length})
        </Button>
        <Button
          variant={filter === "acknowledged" ? "default" : "outline"}
          onClick={() => setFilter("acknowledged")}
        >
          Acknowledged ({alerts.filter(a => a.status === "acknowledged").length})
        </Button>
        <Button
          variant={filter === "resolved" ? "default" : "outline"}
          onClick={() => setFilter("resolved")}
        >
          Resolved ({alerts.filter(a => a.status === "resolved").length})
        </Button>
      </div>

      {isLoading && (
         <Card>
            <CardContent className="p-8 text-center">
                <p className="text-muted-foreground">Loading alerts...</p>
            </CardContent>
        </Card>
      )}

      {/* Alerts List */}
      {!isLoading && (
        <div className="space-y-4">
          {filteredAlerts.map((alert) => (
            <Card key={alert.id} className="hover:shadow-lg transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-3">
                    {getAlertIcon(alert.type)}
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <h4 className="font-medium">{alert.patientName}</h4>
                        <Badge className={getSeverityColor(alert.severity)}>
                          {alert.severity}
                        </Badge>
                        <Badge className={getStatusColor(alert.status)}>
                          {alert.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mb-2">{alert.message}</p>
                      <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>{new Date(alert.timestamp).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex space-x-2">
                    {alert.status === "active" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAcknowledge(alert.id)}
                        >
                          Acknowledge
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleResolve(alert.id)}
                        >
                          Resolve
                        </Button>
                      </>
                    )}
                    {alert.status === "acknowledged" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResolve(alert.id)}
                      >
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* No Alerts Found State */}
      {!isLoading && filteredAlerts.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center">
            <Bell className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No alerts found</h3>
            <p className="text-muted-foreground">
              {filter === "all" 
                ? "No alerts have been generated yet."
                : `No ${filter} alerts found.`
              }
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}