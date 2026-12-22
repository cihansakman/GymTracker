from collections.abc import Sequence
from datetime import date as Date
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlmodel import select

from app.api.deps import DB, CurrentUser, invalid
from app.models import BodyMeasurement, utcnow
from app.schemas.measurements import MeasurementIn, MeasurementOut
from app.schemas.types import PathId

router = APIRouter(prefix="/measurements", tags=["measurements"])

VALUES = MeasurementIn.model_fields.keys() - {"notes"}


@router.get("", response_model=list[MeasurementOut])
async def list_measurements(
    user: CurrentUser, db: DB, limit: Annotated[int, Query(ge=1, le=500)] = 100
) -> Sequence[BodyMeasurement]:
    query = (
        select(BodyMeasurement)
        .where(BodyMeasurement.user_id == user.id)
        .order_by(BodyMeasurement.date.desc())
        .limit(limit)
    )
    return (await db.exec(query)).all()


@router.put("/{date}", response_model=MeasurementOut)
async def save_measurement(
    date: Date, body: MeasurementIn, user: CurrentUser, db: DB
) -> BodyMeasurement:
    if date > utcnow().date() + timedelta(days=1):
        raise invalid(("path", "date"), "Must not be in the future")
    row = {"user_id": user.id, "date": date, **body.model_dump(exclude_unset=True)}
    saved = await db.exec(
        insert(BodyMeasurement)
        .values(row)
        .on_conflict_do_update(constraint="uq_body_measurements_day", set_=row)
        .returning(BodyMeasurement)
    )
    measurement = saved.scalar_one()
    # Checked on the merged row; without a commit the change is rolled back.
    if all(getattr(measurement, field) is None for field in VALUES):
        raise invalid(("body",), "Keep at least one value")
    await db.commit()
    return measurement


@router.delete("/{measurement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_measurement(measurement_id: PathId, user: CurrentUser, db: DB) -> None:
    deleted = await db.exec(
        delete(BodyMeasurement)
        .where(BodyMeasurement.id == measurement_id, BodyMeasurement.user_id == user.id)
        .returning(BodyMeasurement.id)
        .execution_options(synchronize_session=False)
    )
    if deleted.scalar_one_or_none() is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Measurement not found")
    await db.commit()
