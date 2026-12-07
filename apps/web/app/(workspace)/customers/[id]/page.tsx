

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "../../../../lib/supabase";

interface Customer {
  id: string;
  user_id: string;
  name: string;
  email: string;
  country: string;
  created_at: string;
  updated_at: string;
}

interface CustomerActivity {
  id: string;
  activity_type: string;
  description: string;
  created_at: string;
}

interface CustomerNote {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface CustomerFollowup {
  id: string;
  title: string;
  description: string;
  due_date: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "completed";
  created_at: string;
  updated_at: string;
}

interface CustomerOrder {
  id: string;
  order_number: number | string | null;
  order_date: string;
  status: string;
  total_amount: number | string;
  currency_code: string | null;
}

// Convert a database date into the format required by datetime-local.
function toLocalDateTimeInput(dateString: string) {
  const date = new Date(dateString);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function CustomerProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const customerId = params.id;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Customer purchase analytics
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");

  // Notes state
  const [notes, setNotes] = useState<CustomerNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [noteContent, setNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState("");

  // Follow-up state
  const [followups, setFollowups] = useState<CustomerFollowup[]>([]);
  const [followupsLoading, setFollowupsLoading] = useState(true);
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDescription, setFollowupDescription] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState("");
  const [followupPriority, setFollowupPriority] = useState<
    "low" | "medium" | "high"
  >("medium");
