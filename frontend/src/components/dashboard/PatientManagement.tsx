import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit, Trash2, User, Heart, Activity } from "lucide-react";
import { toast } from "sonner";

interface Patient {
  id: string;
  name: string;
  age: number;
  riskFactors: string[];
  status: string;
}
export function PatientManagement() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: "",
    age: "",
    riskFactors: "",
  });

  // Fetch patients on component mount
  useEffect(() => {
    fetchPatients();
  }, []);

  const fetchPatients = async () => {
    try {
      const storedUser = localStorage.getItem("user");
      let doctorEmail = "";

      if (storedUser) {
        try {
          const userObj = JSON.parse(storedUser);
          doctorEmail = userObj.email || "";
        } 
        catch (error) {
          console.error("Error parsing user data from localStorage:", error);
        }
      }
      const response = await fetch(`/api/patients?doctorEmail=${encodeURIComponent(doctorEmail)}`);
      if (response.ok) {
        const data = await response.json();
        setPatients(data);
      } else {
        // No fallback data - show empty state
        setPatients([]);
      }
    } catch (error) {
      console.error("Error fetching patients:", error);
      // No fallback data - show empty state
      setPatients([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddPatient = async () => {
    if (!formData.name || !formData.age) {
      toast.error("Please fill in all required fields");
      return;
    }

    try {
      const storedUser = localStorage.getItem("user");
      let doctorEmail = "";

      if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        doctorEmail = userObj.email || "";
      } 
      catch (error) {
        console.error("Error parsing user data from localStorage:", error);
      }
      }
      
      const patientData = {
        name: formData.name,
        age: parseInt(formData.age),
        riskFactors: formData.riskFactors.split(",").map(f => f.trim()).filter(f => f),
        supervisingDoctorEmail:doctorEmail
      };

      const response = await fetch("/api/patients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patientData),
      });
      let resultData = null;
      try {
        resultData = await response.json();
      } 
      catch {
        console.warn("Response had no JSON body");
      }

      if (response.ok) {
        if (resultData && resultData.patient) {
          setPatients([...patients, resultData.patient]);
        }
        setIsAddDialogOpen(false);
        setFormData({ name: "", age: "", riskFactors: "" });
        toast.success("Patient added successfully");
      } else {
        toast.error(resultData?.error || "Failed to add patient");
      }
    } catch (error) {
      console.error("Error adding patient:", error);
      toast.error("Error adding patient");
    }
  };

  const handleEditPatient = async () => {
    if (!editingPatient || !formData.name || !formData.age) {
      toast.error("Please fill in all required fields");
      return;
    }

    try {
      const patientData = {
        name: formData.name,
        age: parseInt(formData.age),
        riskFactors: formData.riskFactors.split(",").map(f => f.trim()).filter(f => f),
      };

      const response = await fetch(`/api/patients/${editingPatient.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patientData),
      });

      if (response.ok) {
        const updatedPatients = patients.map(p => 
          p.id === editingPatient.id 
            ? { ...p, ...patientData }
            : p
        );
        setPatients(updatedPatients);
        setIsEditDialogOpen(false);
        setEditingPatient(null);
        setFormData({ name: "", age: "", riskFactors: "" });
        toast.success("Patient updated successfully");
      } else {
        const error = await response.json();
        toast.error(error.error || "Failed to update patient");
      }
    } catch (error) {
      console.error("Error updating patient:", error);
      toast.error("Error updating patient");
    }
  };

  const handleDeletePatient = async (patientId: string) => {
    if (!confirm("Are you sure you want to delete this patient?")) {
      return;
    }

    try {
      const response = await fetch(`/api/patients/${patientId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setPatients(patients.filter(p => p.id !== patientId));
        toast.success("Patient deleted successfully");
      } else {
        const error = await response.json();
        toast.error(error.error || "Failed to delete patient");
      }
    } catch (error) {
      console.error("Error deleting patient:", error);
      toast.error("Error deleting patient");
    }
  };

  const openEditDialog = (patient: Patient) => {
    setEditingPatient(patient);
    setFormData({
      name: patient.name,
      age: patient.age.toString(),
      riskFactors: patient.riskFactors.join(", "),
    });
    setIsEditDialogOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "monitoring":
        return "bg-blue-100 text-blue-700";
      case "critical":
        return "bg-red-100 text-red-700";
      case "stable":
        return "bg-green-100 text-green-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Activity className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading patients...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Patient Management</h2>
          <p className="text-muted-foreground">Manage your patient records and monitoring status</p>
        </div>
        
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-700">
              <Plus className="h-4 w-4 mr-2" />
              Add Patient
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Patient</DialogTitle>
              <DialogDescription>
                Enter the patient's information to add them to the monitoring system.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter patient name"
                />
              </div>
              <div>
                <Label htmlFor="age">Age *</Label>
                <Input
                  id="age"
                  type="number"
                  value={formData.age}
                  onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                  placeholder="Enter patient age"
                />
              </div>
              <div>
                <Label htmlFor="riskFactors">Risk Factors</Label>
                <Input
                  id="riskFactors"
                  value={formData.riskFactors}
                  onChange={(e) => setFormData({ ...formData, riskFactors: e.target.value })}
                  placeholder="Enter risk factors (comma-separated)"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddPatient}>Add Patient</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {patients.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-gray-400 mb-4">
            <User className="h-16 w-16 mx-auto" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No patients yet</h3>
          <p className="text-gray-500 mb-6">Get started by adding your first patient to the monitoring system.</p>
          <Button 
            onClick={() => setIsAddDialogOpen(true)}
            className="bg-blue-600 hover:bg-blue-700"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add First Patient
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {patients.map((patient) => (
          <Card key={patient.id} className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <User className="h-5 w-5 text-blue-600" />
                  <CardTitle className="text-lg">{patient.name}</CardTitle>
                </div>
                <Badge className={getStatusColor(patient.status)}>
                  {patient.status}
                </Badge>
              </div>
              <CardDescription>Age: {patient.age} years</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">Risk Factors</h4>
                  <div className="flex flex-wrap gap-1">
                    {patient.riskFactors.map((factor, index) => (
                      <Badge key={index} variant="secondary" className="text-xs">
                        {factor}
                      </Badge>
                    ))}
                  </div>
                </div>
                
                <div className="flex justify-end space-x-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditDialog(patient)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeletePatient(patient.id)}
                    className="text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
          ))}
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Patient</DialogTitle>
            <DialogDescription>
              Update the patient's information.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-name">Name *</Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Enter patient name"
              />
            </div>
            <div>
              <Label htmlFor="edit-age">Age *</Label>
              <Input
                id="edit-age"
                type="number"
                value={formData.age}
                onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                placeholder="Enter patient age"
              />
            </div>
            <div>
              <Label htmlFor="edit-riskFactors">Risk Factors</Label>
              <Input
                id="edit-riskFactors"
                value={formData.riskFactors}
                onChange={(e) => setFormData({ ...formData, riskFactors: e.target.value })}
                placeholder="Enter risk factors (comma-separated)"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleEditPatient}>Update Patient</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
