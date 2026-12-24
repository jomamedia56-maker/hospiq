
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BedDouble,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  Layers3,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  DoorOpen,
  Settings2
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";

import {
  getRooms,
  createRoom,
  updateRoom,
  deleteRoom,
  getRoomCategories,
  createRoomCategory
} from "../lib/api";

import "./Rooms.css";

const ROOM_STATUSES = [
  "available",
  "reserved",
  "occupied",
  "checkout_pending",
  "cleaning",
  "maintenance",
  "deactivated"
];

const STATUS_LABELS = {
  available: "Available",
  reserved: "Reserved",
  occupied: "Occupied",
  checkout_pending: "Checkout pending",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  deactivated: "Deactivated"
};

const EMPTY_ROOM = {
  room_number: "",
  category_id: "",
  floor: "",
  price_override: "",
  status: "available",
  notes: ""
};

const EMPTY_CATEGORY = {
  name: "",
  description: "",
  default_price: ""
};

function extractList(result, key) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.[key])) return result[key];
  if (Array.isArray(result?.data)) return result.data;
  return [];
}

function formatPrice(value) {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2
  }).format(amount);
}

function getRoomPrice(room) {
  if (room.price_override !== null &&
      room.price_override !== undefined &&
      room.price_override !== "") {
    return room.price_override;
  }

  return room.room_categories?.default_price ??
    room.category?.default_price ??
    0;
}

function getCategoryName(room, categories) {
  return (
    room.room_categories?.name ||
    room.category?.name ||
    categories.find(
      category => category.id === room.category_id
    )?.name ||
    "Unassigned category"
  );
}

export default function Rooms() {
  const { workspaceResponse } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];

  const workspace =
    workspaces.length === 1 ? workspaces[0] : null;

  const hotel =
    workspace?.hotel ||
    workspaceResponse?.hotel ||
    {};

  const hotelId =
    hotel.id ||
    workspace?.hotel_id ||
    workspace?.id ||
    "";

  const [rooms, setRooms] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  const [editingRoom, setEditingRoom] = useState(null);

  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);

  const loadData = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError(
        "No active hotel workspace was found. Please refresh your workspace."
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [roomResult, categoryResult] = await Promise.all([
        getRooms(hotelId),
        getRoomCategories(hotelId)
      ]);

      setRooms(extractList(roomResult, "rooms"));
      setCategories(
        extractList(categoryResult, "categories")
      );
    } catch (err) {
      setError(
        err.message || "Unable to load your hotel rooms."
      );
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRooms = useMemo(() => {
    return rooms.filter(room => {
      const roomNumber = String(room.room_number || "")
        .toLowerCase();

      const categoryName = getCategoryName(
        room,
        categories
      ).toLowerCase();

      const searchMatch =
        roomNumber.includes(search.toLowerCase()) ||
        categoryName.includes(search.toLowerCase());

      const statusMatch =
        statusFilter === "all" ||
        room.status === statusFilter;

      const categoryMatch =
        categoryFilter === "all" ||
        room.category_id === categoryFilter;

      return searchMatch && statusMatch && categoryMatch;
    });
  }, [rooms, categories, search, statusFilter, categoryFilter]);

  const roomStats = useMemo(() => ({
    total: rooms.length,
    available: rooms.filter(
      room => room.status === "available"
    ).length,
    occupied: rooms.filter(
      room => room.status === "occupied"
    ).length,
    maintenance: rooms.filter(
      room =>
        room.status === "maintenance" ||
        room.status === "cleaning"
    ).length
  }), [rooms]);

  function notify(message) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3500);
  }

  function openCreateRoom() {
    setEditingRoom(null);

    setRoomForm({
      ...EMPTY_ROOM,
      category_id: categories[0]?.id || ""
    });

    setShowRoomModal(true);
  }

  function openEditRoom(room) {
    setEditingRoom(room);

    setRoomForm({
      room_number: room.room_number || "",
      category_id: room.category_id || "",
      floor: room.floor || "",
      price_override:
        room.price_override === null ||
        room.price_override === undefined
          ? ""
          : String(room.price_override),
      status: room.status || "available",
      notes: room.notes || ""
    });

    setShowRoomModal(true);
  }

  function closeRoomModal() {
    if (saving) return;

    setShowRoomModal(false);
    setEditingRoom(null);
    setRoomForm(EMPTY_ROOM);
  }

  async function handleRoomSubmit(event) {
    event.preventDefault();

    if (!hotelId) {
      setError("Hotel workspace not found.");
      return;
    }

    if (!roomForm.category_id) {
      setError("Please select a room category.");
      return;
    }

    const roomNumber = roomForm.room_number.trim();

    if (!roomNumber || roomNumber.length > 30) {
      setError("Room number must contain 1 to 30 characters.");
      return;
    }

    const priceOverride =
      roomForm.price_override === ""
        ? null
        : Number(roomForm.price_override);

    if (
      priceOverride !== null &&
      (!Number.isFinite(priceOverride) || priceOverride < 0)
    ) {
      setError("Enter a valid room price.");
      return;
    }

    const payload = {
      hotel_id: hotelId,
      category_id: roomForm.category_id,
      room_number: roomNumber,
      floor: roomForm.floor.trim() || null,
      price_override: priceOverride,
      status: roomForm.status,
      notes: roomForm.notes.trim() || null
    };

    setSaving(true);
    setError("");

    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, payload);
        notify("Room updated successfully.");
      } else {
        await createRoom(payload);
        notify("Room created successfully.");
      }

      closeRoomModal();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save room.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(room, status) {
    if (room.status === status) return;

    setError("");

    try {
      await updateRoom(room.id, { status });

      setRooms(current =>
        current.map(item =>
          item.id === room.id
            ? { ...item, status }
            : item
        )
      );

      notify(`Room ${room.room_number} status updated.`);
    } catch (err) {
      setError(err.message || "Unable to update room status.");
    }
  }

  async function handleDeleteRoom(room) {
    const confirmed = window.confirm(
      `Delete room ${room.room_number}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");

    try {
      await deleteRoom(room.id);

      setRooms(current =>
        current.filter(item => item.id !== room.id)
      );

      notify(`Room ${room.room_number} deleted.`);
    } catch (err) {
      setError(err.message || "Unable to delete this room.");
    }
  }

  async function handleCategorySubmit(event) {
    event.preventDefault();

    const name = categoryForm.name.trim();
    const defaultPrice = Number(categoryForm.default_price);

    if (name.length < 2 || name.length > 100) {
      setError("Category name must contain 2 to 100 characters.");
      return;
    }

    if (
      !Number.isFinite(defaultPrice) ||
      defaultPrice < 0
    ) {
      setError("Enter a valid category price.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await createRoomCategory({
        hotel_id: hotelId,
        name,
        description: categoryForm.description.trim() || null,
        default_price: defaultPrice
      });

      setCategoryForm(EMPTY_CATEGORY);
      setShowCategoryModal(false);

      notify("Room category created successfully.");
      await loadData();
    } catch (err) {
      setError(
        err.message || "Unable to create room category."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rooms-page">
      <div className="rooms-page-header">
        <div>
          <span className="rooms-eyebrow">
            HOTEL OPERATIONS
          </span>

          <h2>Room Management</h2>

          <p>
            Manage your room inventory, categories and availability.
          </p>
        </div>

        <div className="rooms-header-actions">
          <button
            className="rooms-secondary-button"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "rooms-spinning" : ""}
            />
            Refresh
          </button>

          <button
            className="rooms-primary-button"
            onClick={openCreateRoom}
            disabled={categories.length === 0}
          >
            <Plus size={18} />
            Add Room
          </button>
        </div>
      </div>

      {error && (
        <div className="rooms-alert rooms-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="rooms-alert rooms-alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <div className="rooms-stats-grid">
        <div className="rooms-stat-card">
          <div className="rooms-stat-icon blue">
            <BedDouble size={21} />
          </div>
          <span>Total Rooms</span>
          <strong>{loading ? "—" : roomStats.total}</strong>
          <small>Registered room inventory</small>
        </div>

        <div className="rooms-stat-card">
          <div className="rooms-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <span>Available</span>
          <strong>{loading ? "—" : roomStats.available}</strong>
          <small>Ready for guests</small>
        </div>

        <div className="rooms-stat-card">
          <div className="rooms-stat-icon purple">
            <DoorOpen size={21} />
          </div>
          <span>Occupied</span>
          <strong>{loading ? "—" : roomStats.occupied}</strong>
          <small>Currently occupied</small>
        </div>

        <div className="rooms-stat-card">
          <div className="rooms-stat-icon gold">
            <Settings2 size={21} />
          </div>
          <span>Needs Attention</span>
          <strong>{loading ? "—" : roomStats.maintenance}</strong>
          <small>Cleaning or maintenance</small>
        </div>
      </div>

      <section className="rooms-category-section">
        <div className="rooms-section-heading">
          <div>
            <h3>Room Categories</h3>
            <p>Set up room types and their default prices.</p>
          </div>

          <button
            className="rooms-secondary-button"
            onClick={() => {
              setCategoryForm(EMPTY_CATEGORY);
              setShowCategoryModal(true);
            }}
          >
            <Plus size={16} />
            Add Category
          </button>
        </div>

        {categories.length === 0 && !loading ? (
          <div className="rooms-category-empty">
            <Layers3 size={25} />
            <div>
              <strong>No room categories yet</strong>
              <p>Create a category before adding rooms.</p>
            </div>
          </div>
        ) : (
          <div className="rooms-category-list">
            {categories.map(category => (
              <div
                className="rooms-category-chip"
                key={category.id}
              >
                <div className="rooms-category-chip-icon">
                  <Layers3 size={17} />
                </div>

                <div>
                  <strong>{category.name}</strong>
                  <span>
                    {formatPrice(category.default_price)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rooms-inventory-section">
        <div className="rooms-section-heading">
          <div>
            <h3>Room Inventory</h3>
            <p>View and manage all registered hotel rooms.</p>
          </div>

          <span className="rooms-result-count">
            {filteredRooms.length} rooms
          </span>
        </div>

        <div className="rooms-toolbar">
          <div className="rooms-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search room number or category..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="rooms-filter">
            <select
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="all">All statuses</option>
              {ROOM_STATUSES.map(status => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="rooms-filter">
            <select
              value={categoryFilter}
              onChange={event =>
                setCategoryFilter(event.target.value)
              }
            >
              <option value="all">All categories</option>
              {categories.map(category => (
                <option
                  key={category.id}
                  value={category.id}
                >
                  {category.name}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        {loading ? (
          <div className="rooms-loading">
            <div className="rooms-loader" />
            <p>Loading hotel rooms...</p>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="rooms-empty-state">
            <div className="rooms-empty-icon">
              <BedDouble size={32} />
            </div>

            <h3>
              {rooms.length === 0
                ? "No rooms added yet"
                : "No matching rooms found"}
            </h3>

            <p>
              {rooms.length === 0
                ? "Create your first room to start managing your hotel inventory."
                : "Try changing your search or filter settings."}
            </p>

            {rooms.length === 0 && categories.length > 0 && (
              <button
                className="rooms-primary-button"
                onClick={openCreateRoom}
              >
                <Plus size={17} />
                Add Your First Room
              </button>
            )}
          </div>
        ) : (
          <div className="rooms-table-wrapper">
            <table className="rooms-table">
              <thead>
                <tr>
                  <th>ROOM</th>
                  <th>CATEGORY</th>
                  <th>FLOOR</th>
                  <th>PRICE / NIGHT</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredRooms.map(room => (
                  <tr key={room.id}>
                    <td>
                      <div className="rooms-number-cell">
                        <div className="rooms-number-icon">
                          <BedDouble size={18} />
                        </div>
                        <strong>{room.room_number}</strong>
                      </div>
                    </td>

                    <td>
                      {getCategoryName(room, categories)}
                    </td>

                    <td>{room.floor || "—"}</td>

                    <td>
                      <strong>
                        {formatPrice(getRoomPrice(room))}
                      </strong>
                    </td>

                    <td>
                      <span
                        className={`rooms-status status-${room.status}`}
                      >
                        {STATUS_LABELS[room.status] || room.status}
                      </span>
                    </td>

                    <td>
                      <div className="rooms-actions">
                        <select
                          aria-label={`Change status for room ${room.room_number}`}
                          value={room.status}
                          onChange={event =>
                            handleStatusChange(
                              room,
                              event.target.value
                            )
                          }
                        >
                          {ROOM_STATUSES.map(status => (
                            <option
                              key={status}
                              value={status}
                            >
                              {STATUS_LABELS[status]}
                            </option>
                          ))}
                        </select>

                        <button
                          className="rooms-icon-button"
                          title="Edit room"
                          onClick={() => openEditRoom(room)}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="rooms-icon-button danger"
                          title="Delete room"
                          onClick={() => handleDeleteRoom(room)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AnimatePresence>
        {showRoomModal && (
          <motion.div
            className="rooms-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget) {
                closeRoomModal();
              }
            }}
          >
            <motion.div
              className="rooms-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
            >
              <div className="rooms-modal-heading">
                <div>
                  <span>ROOM INVENTORY</span>
                  <h3>
                    {editingRoom ? "Edit Room" : "Add New Room"}
                  </h3>
                  <p>
                    Enter the room information below.
                  </p>
                </div>

                <button
                  onClick={closeRoomModal}
                  disabled={saving}
                  aria-label="Close"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                className="rooms-form"
                onSubmit={handleRoomSubmit}
              >
                <label>
                  Room Number *
                  <input
                    value={roomForm.room_number}
                    onChange={event =>
                      setRoomForm({
                        ...roomForm,
                        room_number: event.target.value
                      })
                    }
                    placeholder="e.g. 101"
                    maxLength={30}
                    required
                  />
                </label>

                <label>
                  Room Category *
                  <select
                    value={roomForm.category_id}
                    onChange={event =>
                      setRoomForm({
                        ...roomForm,
                        category_id: event.target.value
                      })
                    }
                    required
                  >
                    <option value="">Select category</option>
                    {categories.map(category => (
                      <option
                        key={category.id}
                        value={category.id}
                      >
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rooms-form-row">
                  <label>
                    Floor
                    <input
                      value={roomForm.floor}
                      onChange={event =>
                        setRoomForm({
                          ...roomForm,
                          floor: event.target.value
                        })
                      }
                      placeholder="e.g. Ground floor"
                    />
                  </label>

                  <label>
                    Price Override (₦)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={roomForm.price_override}
                      onChange={event =>
                        setRoomForm({
                          ...roomForm,
                          price_override: event.target.value
                        })
                      }
                      placeholder="Use category price"
                    />
                  </label>
                </div>

                <label>
                  Room Status
                  <select
                    value={roomForm.status}
                    onChange={event =>
                      setRoomForm({
                        ...roomForm,
                        status: event.target.value
                      })
                    }
                  >
                    {ROOM_STATUSES.map(status => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Notes
                  <textarea
                    rows="3"
                    value={roomForm.notes}
                    onChange={event =>
                      setRoomForm({
                        ...roomForm,
                        notes: event.target.value
                      })
                    }
                    placeholder="Optional room information..."
                  />
                </label>

                <div className="rooms-modal-actions">
                  <button
                    type="button"
                    className="rooms-secondary-button"
                    onClick={closeRoomModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="rooms-primary-button"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingRoom
                        ? "Save Changes"
                        : "Create Room"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCategoryModal && (
          <motion.div
            className="rooms-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget && !saving) {
                setShowCategoryModal(false);
              }
            }}
          >
            <motion.div
              className="rooms-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
            >
              <div className="rooms-modal-heading">
                <div>
                  <span>ROOM CONFIGURATION</span>
                  <h3>Add Room Category</h3>
                  <p>
                    Create a room type and set its default price.
                  </p>
                </div>

                <button
                  onClick={() => setShowCategoryModal(false)}
                  disabled={saving}
                  aria-label="Close"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                className="rooms-form"
                onSubmit={handleCategorySubmit}
              >
                <label>
                  Category Name *
                  <input
                    value={categoryForm.name}
                    onChange={event =>
                      setCategoryForm({
                        ...categoryForm,
                        name: event.target.value
                      })
                    }
                    placeholder="e.g. Standard, Deluxe, Executive"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Default Price Per Night (₦) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={categoryForm.default_price}
                    onChange={event =>
                      setCategoryForm({
                        ...categoryForm,
                        default_price: event.target.value
                      })
                    }
                    placeholder="e.g. 25000"
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    rows="3"
                    value={categoryForm.description}
                    onChange={event =>
                      setCategoryForm({
                        ...categoryForm,
                        description: event.target.value
                      })
                    }
                    placeholder="Describe this room category..."
                  />
                </label>

                <div className="rooms-modal-actions">
                  <button
                    type="button"
                    className="rooms-secondary-button"
                    onClick={() => setShowCategoryModal(false)}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="rooms-primary-button"
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Create Category"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
