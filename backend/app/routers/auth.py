from fastapi import APIRouter, HTTPException, status, Depends

from ..schemas.models import LoginRequest, TokenResponse, UserOut
from ..security import create_access_token, get_current_user
from ..storage import authenticate

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest) -> TokenResponse:
    user = authenticate(payload.email, payload.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    token = create_access_token(subject=user["email"], role=user["role"])
    return TokenResponse(access_token=token, email=user["email"], role=user["role"])


@router.get("/me", response_model=UserOut)
def me(user: dict = Depends(get_current_user)) -> UserOut:
    return UserOut(email=user["email"], role=user["role"])
