<?php

namespace App\Services\Api;

use RuntimeException;

class LasoSessionExpiredException extends RuntimeException
{
    public readonly int $statusCode;

    public readonly string $errorCode;

    public readonly array $details;

    public function __construct(string $message = 'Your administrator session has expired. Please sign in again.')
    {
        parent::__construct($message, 401);
        $this->statusCode = 401;
        $this->errorCode = 'SESSION_EXPIRED';
        $this->details = [];
    }
}
