import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const ticketsFilePath = path.join(process.cwd(), "src/data/sprint-tickets.json");

function getTickets() {
  if (!fs.existsSync(ticketsFilePath)) {
    return [];
  }
  const fileData = fs.readFileSync(ticketsFilePath, "utf8");
  return JSON.parse(fileData);
}

function saveTickets(tickets: any[]) {
  fs.writeFileSync(ticketsFilePath, JSON.stringify(tickets, null, 2), "utf8");
}

export async function GET() {
  try {
    const tickets = getTickets();
    return NextResponse.json({ success: true, tickets });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { ticketId, newStatus, newAssignee, newSprint } = body;

    if (!ticketId) {
      return NextResponse.json({ success: false, error: "ticketId is required" }, { status: 400 });
    }

    let tickets = getTickets();
    let ticketFound = false;

    tickets = tickets.map((ticket: any) => {
      if (ticket.id === ticketId) {
        ticketFound = true;
        return {
          ...ticket,
          ...(newStatus ? { status: newStatus } : {}),
          ...(newAssignee ? { assignee: newAssignee } : {}),
          ...(newSprint ? { sprint: newSprint } : {}),
        };
      }
      return ticket;
    });

    if (!ticketFound) {
      return NextResponse.json({ success: false, error: "Ticket not found" }, { status: 404 });
    }

    saveTickets(tickets);
    return NextResponse.json({ success: true, tickets });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
